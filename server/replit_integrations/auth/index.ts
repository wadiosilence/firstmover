/**
 * @file server/replit_integrations/auth/index.ts
 * @description Authentication module exports for Replit Auth integration.
 * 
 * This module re-exports all authentication functionality:
 * - setupAuth: Initialize Replit Auth with Express app
 * - isAuthenticated: Middleware for protected routes
 * - getSession: Helper to access session data
 * - authStorage: User/session storage interface
 * - registerAuthRoutes: Add auth endpoints to Express app
 * 
 * Usage:
 * ```typescript
 * import { setupAuth, isAuthenticated, authStorage } from "@/replit_integrations/auth";
 * 
 * setupAuth(app, authStorage);
 * app.get("/protected", isAuthenticated, handler);
 * ```
 */

export { setupAuth, isAuthenticated, getSession } from "./replitAuth";
export { authStorage, type IAuthStorage } from "./storage";
export { registerAuthRoutes } from "./routes";
