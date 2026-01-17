/**
 * @file server/adminRoutes.ts
 * @description Admin panel API routes for the MarketPulse platform.
 * 
 * This module provides administrative functionality including:
 * - User management (list, view, search users)
 * - Subscription gifting (grant/revoke Pro access for beta testers)
 * - Role management (promote/demote users to admin)
 * - Dashboard metrics (total users, subscribers, volume)
 * - Audit logging (track all admin actions)
 * 
 * All routes require both authentication and admin role verification.
 * Admin role is verified by checking the database (not session data)
 * to ensure accurate permission checking.
 */

import type { Express, Request, Response, NextFunction } from "express";
import { storage } from "./storage";
import { isAuthenticated } from "./replit_integrations/auth";
import { authStorage } from "./replit_integrations/auth/storage";
import type { GiftDuration } from "@shared/models/subscription";

/**
 * Middleware to verify admin role.
 * 
 * IMPORTANT: This reads from the database, not session data.
 * The session (req.user) only contains OIDC claims (sub, email, etc.),
 * not database fields like 'role'. Always use authStorage.getUser()
 * for accurate role verification.
 * 
 * @param req - Express request object
 * @param res - Express response object
 * @param next - Next middleware function
 * @returns 401 if not authenticated, 403 if not admin, calls next() if admin
 * 
 * @example
 * app.get("/api/admin/users", isAuthenticated, isAdmin, handler);
 */
export async function isAdmin(req: Request, res: Response, next: NextFunction) {
  // Extract user ID from session OIDC claims
  const sessionUser = req.user as { claims?: { sub?: string } } | undefined;
  
  if (!sessionUser?.claims?.sub) {
    return res.status(401).json({ error: "Authentication required" });
  }
  
  try {
    // authStorage.getUser: Fetches user from database by ID
    // Input: userId (string)
    // Output: User object with role field, or null
    const dbUser = await authStorage.getUser(sessionUser.claims.sub);
    if (!dbUser || dbUser.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" });
    }
    next();
  } catch (error) {
    console.error("Error checking admin status:", error);
    return res.status(500).json({ error: "Failed to verify admin status" });
  }
}

/**
 * Creates an audit log entry for admin actions.
 * Audit logs track all administrative changes for security and accountability.
 * 
 * @param adminId - ID of the admin performing the action
 * @param adminEmail - Email of the admin (for display purposes)
 * @param action - Type of action (gift_pro, revoke_gift, change_role)
 * @param targetUserId - ID of the affected user (optional)
 * @param targetUserEmail - Email of the affected user (optional)
 * @param details - Additional details about the action (optional)
 * @param ipAddress - IP address of the request (optional)
 * @returns Promise<void>
 * 
 * @example
 * await createAuditLog("admin123", "admin@example.com", "gift_pro", "user456", "user@example.com", { duration: 30 });
 */
async function createAuditLog(
  adminId: string,
  adminEmail: string | null,
  action: string,
  targetUserId?: string,
  targetUserEmail?: string | null,
  details?: object,
  ipAddress?: string
): Promise<void> {
  try {
    // storage.createAuditLog: Persists audit log to database
    // Input: { adminId, adminEmail, action, targetUserId, targetUserEmail, details, ipAddress }
    // Output: void
    await storage.createAuditLog({
      adminId,
      adminEmail: adminEmail || undefined,
      action,
      targetUserId,
      targetUserEmail: targetUserEmail || undefined,
      details: details ? JSON.stringify(details) : undefined,
      ipAddress,
    });
  } catch (error) {
    // Don't fail the main operation if audit logging fails
    console.error("Failed to create audit log:", error);
  }
}

/**
 * Registers all admin routes with the Express application.
 * All routes are protected with isAuthenticated and isAdmin middleware.
 * 
 * @param app - The Express application instance
 * @returns void
 * 
 * Available endpoints:
 * - GET /api/admin/users - List all users with pagination/filtering
 * - GET /api/admin/users/:id - Get a single user
 * - POST /api/admin/users/:id/gift - Gift Pro subscription
 * - POST /api/admin/users/:id/revoke-gift - Revoke gifted subscription
 * - PATCH /api/admin/users/:id/role - Change user role
 * - GET /api/admin/metrics - Dashboard metrics
 * - GET /api/admin/audit-logs - Admin action history
 * - GET /api/admin/check - Check if current user is admin
 */
export function registerAdminRoutes(app: Express): void {
  
  /**
   * GET /api/admin/users
   * Returns paginated list of all users with optional filtering.
   * 
   * Query params:
   * - search: Search by email or name
   * - role: Filter by role (user, admin)
   * - tier: Filter by subscription tier (free, pro)
   * - page: Page number (default: 1)
   * - limit: Results per page (default: 20)
   */
  app.get("/api/admin/users", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { search, role, tier, page = "1", limit = "20" } = req.query;
      
      // storage.getAllUsers: Fetches users with filtering and pagination
      // Input: { search, role, tier, page, limit }
      // Output: Array of User objects
      const users = await storage.getAllUsers({
        search: search as string | undefined,
        role: role as string | undefined,
        tier: tier as string | undefined,
        page: parseInt(page as string),
        limit: parseInt(limit as string),
      });
      
      res.json(users);
    } catch (error) {
      console.error("Error fetching admin users:", error);
      res.status(500).json({ error: "Failed to fetch users" });
    }
  });

  /**
   * GET /api/admin/users/:id
   * Returns a single user by ID.
   */
  app.get("/api/admin/users/:id", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const user = await storage.getUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ error: "Failed to fetch user" });
    }
  });

  /**
   * POST /api/admin/users/:id/gift
   * Grants Pro subscription to a user for a specified duration.
   * Used for beta testers and special access.
   * 
   * Request body:
   * - duration: Number of days (30, 90, 365) or -1 for unlimited
   * - notes: Optional notes about the gift
   */
  app.post("/api/admin/users/:id/gift", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const adminUser = req.user as { id: string; email?: string };
      const { duration, notes } = req.body as { duration: GiftDuration; notes?: string };
      const targetUserId = req.params.id;
      
      // Validate required fields
      if (!duration) {
        return res.status(400).json({ error: "Duration is required" });
      }
      
      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }

      // Calculate expiration date (-1 means unlimited)
      let giftExpiresAt: Date | null = null;
      if (duration !== -1) {
        giftExpiresAt = new Date();
        giftExpiresAt.setDate(giftExpiresAt.getDate() + duration);
      }

      // storage.giftProToUser: Updates user with Pro subscription gift
      // Input: userId, { giftedBy, giftExpiresAt, giftNotes }
      // Output: Updated User object
      const updatedUser = await storage.giftProToUser(targetUserId, {
        giftedBy: adminUser.id,
        giftExpiresAt,
        giftNotes: notes,
      });

      // Log the admin action for audit trail
      await createAuditLog(
        adminUser.id,
        adminUser.email || null,
        "gift_pro",
        targetUserId,
        targetUser.email,
        { duration, notes, expiresAt: giftExpiresAt },
        req.ip
      );

      res.json({
        success: true,
        user: {
          id: updatedUser.id,
          email: updatedUser.email,
          subscriptionTier: updatedUser.subscriptionTier,
          giftExpiresAt: updatedUser.giftExpiresAt,
        },
      });
    } catch (error) {
      console.error("Error gifting Pro:", error);
      res.status(500).json({ error: "Failed to gift Pro subscription" });
    }
  });

  /**
   * POST /api/admin/users/:id/revoke-gift
   * Revokes a previously gifted Pro subscription.
   */
  app.post("/api/admin/users/:id/revoke-gift", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const adminUser = req.user as { id: string; email?: string };
      const targetUserId = req.params.id;
      
      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }

      // Verify user has a gifted subscription
      if (!targetUser.isGifted) {
        return res.status(400).json({ error: "User does not have a gifted subscription" });
      }

      // storage.revokeGiftFromUser: Removes gift and reverts to free tier
      // Input: userId
      // Output: Updated User object
      const updatedUser = await storage.revokeGiftFromUser(targetUserId);

      await createAuditLog(
        adminUser.id,
        adminUser.email || null,
        "revoke_gift",
        targetUserId,
        targetUser.email,
        {},
        req.ip
      );

      res.json({
        success: true,
        user: {
          id: updatedUser.id,
          email: updatedUser.email,
          subscriptionTier: updatedUser.subscriptionTier,
        },
      });
    } catch (error) {
      console.error("Error revoking gift:", error);
      res.status(500).json({ error: "Failed to revoke gift" });
    }
  });

  /**
   * PATCH /api/admin/users/:id/role
   * Updates a user's role (user or admin).
   * Prevents admins from changing their own role.
   * 
   * Request body:
   * - role: New role ("user" or "admin")
   */
  app.patch("/api/admin/users/:id/role", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const adminUser = req.user as { id: string; email?: string };
      const { role } = req.body as { role: "user" | "admin" };
      const targetUserId = req.params.id;
      
      // Validate role value
      if (!role || !["user", "admin"].includes(role)) {
        return res.status(400).json({ error: "Valid role is required (user or admin)" });
      }

      // Prevent self-demotion (security measure)
      if (targetUserId === adminUser.id) {
        return res.status(400).json({ error: "Cannot change your own role" });
      }
      
      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }

      // storage.updateUserRole: Updates user's role in database
      // Input: userId, role
      // Output: Updated User object
      const updatedUser = await storage.updateUserRole(targetUserId, role);

      await createAuditLog(
        adminUser.id,
        adminUser.email || null,
        "change_role",
        targetUserId,
        targetUser.email,
        { oldRole: targetUser.role, newRole: role },
        req.ip
      );

      res.json({
        success: true,
        user: {
          id: updatedUser.id,
          email: updatedUser.email,
          role: updatedUser.role,
        },
      });
    } catch (error) {
      console.error("Error updating role:", error);
      res.status(500).json({ error: "Failed to update user role" });
    }
  });

  /**
   * GET /api/admin/metrics
   * Returns dashboard metrics for the admin panel.
   * Includes total users, Pro subscribers, volume, active alerts, etc.
   */
  app.get("/api/admin/metrics", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      // storage.getAdminMetrics: Aggregates admin dashboard statistics
      // Output: { totalUsers, proUsers, totalVolume, activeAlerts, ... }
      const metrics = await storage.getAdminMetrics();
      res.json(metrics);
    } catch (error) {
      console.error("Error fetching admin metrics:", error);
      res.status(500).json({ error: "Failed to fetch metrics" });
    }
  });

  /**
   * GET /api/admin/audit-logs
   * Returns admin action audit logs with optional filtering.
   * 
   * Query params:
   * - page: Page number (default: 1)
   * - limit: Results per page (default: 50)
   * - action: Filter by action type
   * - adminId: Filter by admin who performed action
   */
  app.get("/api/admin/audit-logs", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { page = "1", limit = "50", action, adminId } = req.query;
      
      // storage.getAuditLogs: Fetches audit logs with filtering
      // Input: { page, limit, action, adminId }
      // Output: Array of AuditLog objects
      const logs = await storage.getAuditLogs({
        page: parseInt(page as string),
        limit: parseInt(limit as string),
        action: action as string | undefined,
        adminId: adminId as string | undefined,
      });
      
      res.json(logs);
    } catch (error) {
      console.error("Error fetching audit logs:", error);
      res.status(500).json({ error: "Failed to fetch audit logs" });
    }
  });

  /**
   * GET /api/admin/check
   * Checks if the current authenticated user has admin role.
   * Used by frontend to conditionally show admin UI.
   * 
   * Note: Only requires isAuthenticated, not isAdmin.
   * Returns { isAdmin: boolean } for any authenticated user.
   */
  app.get("/api/admin/check", isAuthenticated, async (req, res) => {
    try {
      const sessionUser = req.user as { claims?: { sub?: string } } | undefined;
      const userId = sessionUser?.claims?.sub;
      
      if (!userId) {
        return res.json({ isAdmin: false });
      }
      
      // Check database for admin role
      const dbUser = await authStorage.getUser(userId);
      res.json({
        isAdmin: dbUser?.role === "admin",
      });
    } catch (error) {
      console.error("Error checking admin status:", error);
      res.status(500).json({ error: "Failed to check admin status" });
    }
  });
}
