/**
 * @file server/replit_integrations/auth/routes.ts
 * @description Authentication routes for user data retrieval.
 * 
 * This module registers API endpoints for authenticated user data:
 * - GET /api/auth/user - Returns current user profile from database
 * 
 * These routes complement the OIDC authentication routes in replitAuth.ts.
 * They require authentication via the isAuthenticated middleware.
 */

import type { Express } from "express";
import { authStorage } from "./storage";
import { isAuthenticated } from "./replitAuth";
import { sanitizeUserForClient } from "@shared/models/auth";

/**
 * Registers auth-specific API routes on the Express app.
 * 
 * Routes registered:
 * - GET /api/auth/user - Returns full user record from database
 *   - Requires authentication
 *   - Returns user with role, subscription, and profile data
 * 
 * IMPORTANT: Uses authStorage.getUser to fetch database record,
 * not session data. This ensures role and subscription fields
 * are always current.
 * 
 * @param app - Express application instance
 */
export function registerAuthRoutes(app: Express): void {
  /**
   * Get current authenticated user from database.
   * Returns full user record including role and subscription info.
   */
  app.get("/api/auth/user", isAuthenticated, async (req: any, res) => {
    try {
      // Get user ID from OIDC claims (session data)
      const userId = req.user.claims.sub;
      
      // Fetch full user record from database
      // IMPORTANT: Don't use req.user for role/subscription - it only has OIDC claims
      // authStorage.getUser: Fetches user by ID from users table
      const user = await authStorage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // Sanitize response to remove sensitive fields (Stripe IDs, admin notes)
      res.json(sanitizeUserForClient(user));
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });
}
