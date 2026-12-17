/**
 * @file server/index.ts
 * @description Main entry point for the MarketPulse Express server.
 * 
 * This file initializes and configures the Express application with:
 * - Security middleware (Helmet for headers, rate limiting)
 * - Request parsing (JSON, URL-encoded)
 * - Request logging for API endpoints
 * - Route registration
 * - Static file serving (production) or Vite dev server (development)
 * 
 * The server binds to port 5000 (or PORT env var) and serves both
 * the API and frontend from a single process.
 */

import express, { type Request, Response, NextFunction } from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { runMigrations } from "stripe-replit-sync";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { getStripeSync, isStripeConfigured } from "./stripeClient";
import { WebhookHandlers } from "./webhookHandlers";
import { startDataIngestionJob } from "./jobs/dataIngestionJob";
import { startMarketEdgeJob } from "./jobs/marketEdgeJob";
import { startMyTradesSchedule } from "./myTrades/schedule";

/**
 * Parts bin: features that are parked (kept in the code, switched off).
 * Set the env var to "1" to bring one back.
 * - ENABLE_LEGACY_INGESTION: Polymarket sync + 2-minute Kalshi trade sync (new-account tracker)
 * - ENABLE_STRIPE: Stripe schema sync, webhooks and Pro checkout
 */
const ENABLE_LEGACY_INGESTION = process.env.ENABLE_LEGACY_INGESTION === "1";
const ENABLE_STRIPE = process.env.ENABLE_STRIPE === "1";

const app = express();
const httpServer = createServer(app);

/**
 * Extends the IncomingMessage interface to include rawBody.
 * Used for Stripe webhook signature verification.
 */
declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

/**
 * Configure security headers using Helmet.
 * Sets CSP, disables embedding, and other security best practices.
 */
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://*.list-manage.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https:", "wss:"],
        formAction: ["'self'", "https://*.list-manage.com"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

/**
 * Global rate limiter configuration.
 * Limits all routes to 100 requests per 15 minutes per IP.
 * Helps prevent abuse and DDoS attacks.
 */
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  // In development, Vite serves hundreds of module files per page load.
  skip: (req) => process.env.NODE_ENV !== "production" && !req.path.startsWith("/api"),
  message: { error: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Strict rate limiter for authentication endpoints.
 * Limits auth routes to 10 requests per 15 minutes per IP.
 * Prevents brute force login attempts.
 * @exports authLimiter - Used in auth routes
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: "Too many authentication attempts, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * API rate limiter for general API endpoints.
 * Limits API routes to 60 requests per minute per IP.
 * Balances usability with protection against abuse.
 * @exports apiLimiter - Used in API routes
 */
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { error: "Too many API requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

// Apply rate limiters
app.use(globalLimiter);
app.use("/api", apiLimiter);

/**
 * Initialize Stripe schema and sync data on startup.
 * This is called before registering routes to ensure
 * the stripe schema tables exist for querying.
 */
async function initStripe() {
  if (!ENABLE_STRIPE) {
    log("Stripe is parked (set ENABLE_STRIPE=1 to turn it back on)", "stripe");
    return;
  }
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    log("DATABASE_URL not set, skipping Stripe initialization", "stripe");
    return;
  }

  // Check if Stripe is configured via Replit connection
  const stripeConfigured = await isStripeConfigured();
  if (!stripeConfigured) {
    log("Stripe not configured, skipping initialization", "stripe");
    return;
  }

  try {
    log("Initializing Stripe schema...", "stripe");
    await runMigrations({ databaseUrl });
    log("Stripe schema ready", "stripe");

    // Get StripeSync instance
    const stripeSync = await getStripeSync();

    // Set up managed webhook
    log("Setting up managed webhook...", "stripe");
    const webhookBaseUrl = `https://${process.env.REPLIT_DOMAINS?.split(',')[0]}`;
    try {
      const result = await stripeSync.findOrCreateManagedWebhook(
        `${webhookBaseUrl}/api/stripe/webhook`
      );
      if (result && result.webhook) {
        log(`Webhook configured: ${result.webhook.url}`, "stripe");
      } else {
        log("Webhook created (no URL returned)", "stripe");
      }
    } catch (webhookError) {
      log("Could not set up managed webhook, will use existing webhook endpoint", "stripe");
      console.error("Webhook setup error:", webhookError);
    }

    // Sync all existing Stripe data in background
    log("Starting Stripe data sync...", "stripe");
    stripeSync.syncBackfill()
      .then(() => {
        log("Stripe data synced", "stripe");
      })
      .catch((err: any) => {
        console.error("Error syncing Stripe data:", err);
      });
  } catch (error) {
    console.error("Failed to initialize Stripe:", error);
    // Don't throw - allow app to start without Stripe
  }
}

/**
 * Register Stripe webhook route BEFORE express.json() middleware.
 * This is critical - webhook needs raw Buffer, not parsed JSON.
 */
app.post(
  '/api/stripe/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const signature = req.headers['stripe-signature'];

    if (!signature) {
      return res.status(400).json({ error: 'Missing stripe-signature' });
    }

    try {
      const sig = Array.isArray(signature) ? signature[0] : signature;

      // Validate that req.body is a Buffer
      if (!Buffer.isBuffer(req.body)) {
        console.error('STRIPE WEBHOOK ERROR: req.body is not a Buffer');
        return res.status(500).json({ error: 'Webhook processing error' });
      }

      await WebhookHandlers.processWebhook(req.body as Buffer, sig);
      res.status(200).json({ received: true });
    } catch (error: any) {
      console.error('Webhook error:', error.message);
      res.status(400).json({ error: 'Webhook processing error' });
    }
  }
);

/**
 * Configure JSON body parser with raw body preservation.
 * Raw body is needed for legacy Stripe webhook handling.
 */
app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

/**
 * Logs a formatted message to the console with timestamp.
 * 
 * @param message - The message to log
 * @param source - The source identifier (default: "express")
 * @returns void
 * 
 * @example
 * log("Server started", "startup");
 * // Output: "10:30:45 AM [startup] Server started"
 */
export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

/**
 * Request logging middleware for API endpoints.
 * Logs method, path, status code, duration, and response body.
 * Only logs requests to /api/* routes.
 */
app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  // Intercept res.json to capture response body for logging
  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      // Never log My Trades responses: they hold Wade's account data.
      if (capturedJsonResponse && !path.startsWith("/api/my-trades")) {
        const body = JSON.stringify(capturedJsonResponse);
        logLine += ` :: ${body.length > 300 ? `${body.slice(0, 300)}…` : body}`;
      }

      log(logLine);
    }
  });

  next();
});

/**
 * Main application initialization.
 * Initializes Stripe, registers routes, sets up error handling, and starts the server.
 */
(async () => {
  // Initialize Stripe schema and sync data
  await initStripe();

  // registerRoutes: Registers all API routes and authentication
  // Input: HTTP server and Express app
  // Output: void (mutates app with route handlers)
  await registerRoutes(httpServer, app);

  /**
   * Global error handler middleware.
   * Catches unhandled errors and returns JSON response.
   */
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // Setup frontend serving based on environment
  if (process.env.NODE_ENV === "production") {
    // serveStatic: Serves built frontend files from dist/public
    serveStatic(app);
  } else {
    // setupVite: Configures Vite dev server with HMR for development
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // Start server on configured port (default 5000)
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
      
      // Market Edge: refresh Kalshi markets every 30 minutes
      startMarketEdgeJob();

      // My Trades: read-only sync of Wade's Kalshi fills/settlements/positions, 4x a day ET
      startMyTradesSchedule();

      // Parked: new-account tracker ingestion (Polymarket + Kalshi trades)
      if (ENABLE_LEGACY_INGESTION) {
        log("Starting data ingestion jobs...", "ingestion");
        startDataIngestionJob();
      } else {
        log("Legacy ingestion is parked (set ENABLE_LEGACY_INGESTION=1 to turn it back on)", "ingestion");
      }
    },
  );
})();
