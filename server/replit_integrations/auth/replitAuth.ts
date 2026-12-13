/**
 * @file server/replit_integrations/auth/replitAuth.ts
 * @description Replit OIDC authentication integration for MarketPulse.
 * 
 * This module implements Replit's OpenID Connect authentication:
 * - OIDC client configuration via discovery
 * - Session management with PostgreSQL store
 * - Passport.js strategy registration
 * - Token refresh handling
 * - Rate limiting on auth endpoints
 * 
 * Security features:
 * - HttpOnly, Secure cookies with SameSite=Lax
 * - 10 requests per 15 minutes rate limit on auth endpoints
 * - Automatic token refresh before expiration
 * - Session TTL of 1 week
 * 
 * @requires SESSION_SECRET - Secret for session encryption
 * @requires DATABASE_URL - PostgreSQL connection for session store
 * @requires ISSUER_URL - OIDC issuer URL (defaults to Replit)
 * @requires REPL_ID - Replit application ID
 */

import * as client from "openid-client";
import { Strategy, type VerifyFunction } from "openid-client/passport";

import passport from "passport";
import session from "express-session";
import type { Express, RequestHandler } from "express";
import memoize from "memoizee";
import connectPg from "connect-pg-simple";
import rateLimit from "express-rate-limit";
import { authStorage } from "./storage";

/**
 * Rate limiter for authentication endpoints.
 * Prevents brute force attacks on login flow.
 * Limit: 10 requests per 15 minutes per IP.
 */
const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: "Too many authentication attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Memoized OIDC configuration fetcher.
 * Caches the OIDC discovery response for 1 hour to avoid
 * repeated network requests.
 * 
 * @returns Promise<OIDCConfig> - OIDC configuration from discovery
 */
const getOidcConfig = memoize(
  async () => {
    // client.discovery: Fetches OIDC configuration from /.well-known/openid-configuration
    return await client.discovery(
      new URL(process.env.ISSUER_URL ?? "https://replit.com/oidc"),
      process.env.REPL_ID!
    );
  },
  { maxAge: 3600 * 1000 } // Cache for 1 hour
);

/**
 * Creates and returns the Express session middleware.
 * Uses PostgreSQL for session storage via connect-pg-simple.
 * 
 * @returns session.RequestHandler - Configured session middleware
 */
export function getSession() {
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week
  
  // connectPg: Creates PostgreSQL session store adapter
  const pgStore = connectPg(session);
  const sessionStore = new pgStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: false, // Table created via schema migration
    ttl: sessionTtl,
    tableName: "sessions",
  });
  
  return session({
    secret: process.env.SESSION_SECRET!,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,     // Prevents XSS access to cookie
      secure: true,       // HTTPS only
      sameSite: "lax",    // CSRF protection
      maxAge: sessionTtl,
    },
  });
}

/**
 * Updates user session with new token data.
 * Called after initial auth and token refresh.
 * 
 * @param user - Express user object from session
 * @param tokens - Token response from OIDC provider
 */
function updateUserSession(
  user: any,
  tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers
) {
  // tokens.claims(): Decodes JWT to extract user claims
  user.claims = tokens.claims();
  user.access_token = tokens.access_token;
  user.refresh_token = tokens.refresh_token;
  user.expires_at = user.claims?.exp;
}

/**
 * Checks if an email should be auto-granted admin role.
 * Uses ADMIN_EMAILS environment variable (comma-separated list).
 * 
 * @param email - User's email address
 * @returns boolean - True if email is in admin list
 */
function isAdminEmail(email: string): boolean {
  const adminEmails = process.env.ADMIN_EMAILS || "";
  const adminList = adminEmails.split(",").map(e => e.trim().toLowerCase()).filter(e => e);
  return adminList.includes(email.toLowerCase());
}

/**
 * Creates or updates user in database from OIDC claims.
 * Called on every successful authentication.
 * Auto-grants admin role if email is in ADMIN_EMAILS env var.
 * 
 * @param claims - OIDC claims from token
 */
async function upsertUser(claims: any) {
  const email = claims["email"] as string;
  const shouldBeAdmin = isAdminEmail(email);
  
  // Check if user already exists to preserve existing role for non-admin emails
  const existingUser = await authStorage.getUser(claims["sub"]);
  
  // Determine role: auto-grant admin if in ADMIN_EMAILS, otherwise preserve existing or default to "user"
  let role = existingUser?.role || "user";
  if (shouldBeAdmin && role !== "admin") {
    role = "admin";
    console.log(`[auth] Auto-granting admin role to ${email} (in ADMIN_EMAILS)`);
  }
  
  // authStorage.upsertUser: Creates user or updates existing by ID
  await authStorage.upsertUser({
    id: claims["sub"],
    email: email,
    firstName: claims["first_name"],
    lastName: claims["last_name"],
    profileImageUrl: claims["profile_image_url"],
    role: role,
  });
}

/**
 * Sets up Replit authentication on the Express app.
 * Registers session middleware, passport, and auth routes.
 * 
 * Routes registered:
 * - GET /api/login - Initiates OIDC login flow
 * - GET /api/callback - OIDC callback handler
 * - GET /api/logout - Logs out user and ends session
 * 
 * @param app - Express application instance
 */
export async function setupAuth(app: Express) {
  if (isDevAuthBypass()) {
    await setupDevAuthBypass(app);
    return;
  }

  // Enable proxy trust for secure cookies behind reverse proxy
  app.set("trust proxy", 1);
  app.use(getSession());
  app.use(passport.initialize());
  app.use(passport.session());

  const config = await getOidcConfig();

  // Passport verify function - called after OIDC authentication
  // IMPORTANT: Checks allowlist before allowing sign-in (invite-only mode)
  // Admin emails bypass allowlist check for production access
  const verify: VerifyFunction = async (
    tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers,
    verified: passport.AuthenticateCallback
  ) => {
    const claims = tokens.claims()!;
    const email = claims["email"] as string;
    
    // Check if this is an admin email (bypasses allowlist)
    const adminEmail = isAdminEmail(email);
    if (adminEmail) {
      console.log(`[auth] Admin email ${email} bypassing allowlist check`);
    }
    
    // Check if user is in allowlist (invite-only access)
    const allowlistEntry = await authStorage.checkAllowlist(email);
    
    // Also check if user already exists (existing users can always login)
    const existingUser = await authStorage.getUser(claims["sub"]);
    
    // Allow login if: admin email, in allowlist, or existing user
    if (!adminEmail && !allowlistEntry && !existingUser) {
      // User not invited, not admin, and doesn't exist - reject login
      console.log(`[auth] Access denied for ${email} - not in allowlist`);
      return verified(new Error("ACCESS_DENIED"), false);
    }
    
    const user = {};
    updateUserSession(user, tokens);
    await upsertUser(claims);
    
    // Mark as accepted if this is first login from allowlist
    if (allowlistEntry && allowlistEntry.status === "pending") {
      await authStorage.markAllowlistAccepted(email);
      console.log(`[auth] Allowlist entry accepted for ${email}`);
    }
    
    verified(null, user);
  };

  // Track registered strategies for multi-domain support
  const registeredStrategies = new Set<string>();

  /**
   * Ensures OIDC strategy exists for a given domain.
   * Supports multi-domain deployments with dynamic callback URLs.
   * 
   * @param domain - The hostname to register strategy for
   */
  const ensureStrategy = (domain: string) => {
    const strategyName = `replitauth:${domain}`;
    if (!registeredStrategies.has(strategyName)) {
      // Strategy: OIDC passport strategy with configured callback
      const strategy = new Strategy(
        {
          name: strategyName,
          config,
          scope: "openid email profile offline_access",
          callbackURL: `https://${domain}/api/callback`,
        },
        verify
      );
      passport.use(strategy);
      registeredStrategies.add(strategyName);
    }
  };

  // Passport serialization - stores entire user object in session
  passport.serializeUser((user: Express.User, cb) => cb(null, user));
  passport.deserializeUser((user: Express.User, cb) => cb(null, user));

  // Login route - initiates OIDC authentication flow
  app.get("/api/login", authRateLimiter, (req, res, next) => {
    ensureStrategy(req.hostname);
    // passport.authenticate: Redirects to OIDC provider login page
    passport.authenticate(`replitauth:${req.hostname}`, {
      prompt: "login consent",
      scope: ["openid", "email", "profile", "offline_access"],
    })(req, res, next);
  });

  // Callback route - handles OIDC provider redirect
  app.get("/api/callback", authRateLimiter, (req, res, next) => {
    ensureStrategy(req.hostname);
    passport.authenticate(`replitauth:${req.hostname}`, {
      successReturnToOrRedirect: "/",
      failureRedirect: "/api/login",
    })(req, res, next);
  });

  // Logout route - ends session and redirects to OIDC logout
  app.get("/api/logout", authRateLimiter, (req, res) => {
    req.logout(() => {
      // buildEndSessionUrl: Creates OIDC provider logout URL
      res.redirect(
        client.buildEndSessionUrl(config, {
          client_id: process.env.REPL_ID!,
          post_logout_redirect_uri: `${req.protocol}://${req.hostname}`,
        }).href
      );
    });
  });
}

/**
 * Middleware to require authenticated user.
 * Checks session validity and refreshes token if needed.
 * 
 * Returns 401 Unauthorized if:
 * - User is not authenticated
 * - Token is expired and cannot be refreshed
 * 
 * @param req - Express request
 * @param res - Express response
 * @param next - Next middleware function
 */
export const isAuthenticated: RequestHandler = async (req, res, next) => {
  const user = req.user as any;

  // Check if user is authenticated and has token expiry
  if (!req.isAuthenticated() || !user.expires_at) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  // Check if token is still valid
  const now = Math.floor(Date.now() / 1000);
  if (now <= user.expires_at) {
    return next();
  }

  // Token expired - attempt refresh
  const refreshToken = user.refresh_token;
  if (!refreshToken) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    const config = await getOidcConfig();
    // refreshTokenGrant: Exchanges refresh token for new access token
    const tokenResponse = await client.refreshTokenGrant(config, refreshToken);
    updateUserSession(user, tokenResponse);
    return next();
  } catch (error) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }
};

// ---------------------------------------------------------------------------
// Local-only login bypass
// ---------------------------------------------------------------------------

/**
 * DEV_AUTH_BYPASS=1 signs every request in as a local dev user, so the app can
 * run (and be screenshotted) outside Replit. Ignored when NODE_ENV=production.
 */
export function isDevAuthBypass(): boolean {
  return process.env.DEV_AUTH_BYPASS === "1" && process.env.NODE_ENV !== "production";
}

const DEV_USER_ID = "dev-local-user";

async function setupDevAuthBypass(app: Express) {
  console.warn("[auth] DEV_AUTH_BYPASS is on: every request is signed in as a local dev user");
  await authStorage.upsertUser({
    id: DEV_USER_ID,
    email: "dev@localhost",
    firstName: "Local",
    lastName: "Dev",
    profileImageUrl: null,
  });
  app.use((req: any, _res, next) => {
    req.user = {
      claims: { sub: DEV_USER_ID, email: "dev@localhost" },
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    };
    req.isAuthenticated = () => true;
    next();
  });
  app.get("/api/login", (_req, res) => res.redirect("/"));
  app.get("/api/logout", (_req, res) => res.redirect("/"));
}
