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
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";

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
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https:", "wss:"],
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
 * Configure JSON body parser with raw body preservation.
 * Raw body is needed for Stripe webhook signature verification.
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
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

/**
 * Main application initialization.
 * Registers routes, sets up error handling, and starts the server.
 */
(async () => {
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
    },
  );
})();
