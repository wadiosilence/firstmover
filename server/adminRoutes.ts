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
      
      console.log("[admin/check] Session user:", JSON.stringify(sessionUser, null, 2));
      console.log("[admin/check] User ID from claims:", userId);
      
      if (!userId) {
        console.log("[admin/check] No userId found, returning isAdmin: false");
        return res.json({ isAdmin: false });
      }
      
      // Check database for admin role
      const dbUser = await authStorage.getUser(userId);
      console.log("[admin/check] DB user found:", dbUser ? `id=${dbUser.id}, email=${dbUser.email}, role=${dbUser.role}` : "null");
      
      res.json({
        isAdmin: dbUser?.role === "admin",
      });
    } catch (error) {
      console.error("Error checking admin status:", error);
      res.status(500).json({ error: "Failed to check admin status" });
    }
  });

  // ============================================
  // ALLOWLIST MANAGEMENT (Invite-Only Access)
  // ============================================

  /**
   * GET /api/admin/allowlist
   * Returns all allowlist entries for managing beta invites.
   */
  app.get("/api/admin/allowlist", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const entries = await authStorage.getAllowlist();
      res.json(entries);
    } catch (error) {
      console.error("Error fetching allowlist:", error);
      res.status(500).json({ error: "Failed to fetch allowlist" });
    }
  });

  /**
   * POST /api/admin/allowlist
   * Adds an email to the allowlist for beta access.
   * 
   * Request body:
   * - email: Email to invite
   * - notes: Optional notes about the invite
   */
  app.post("/api/admin/allowlist", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const sessionUser = req.user as { claims?: { sub?: string; email?: string } };
      const adminId = sessionUser?.claims?.sub;
      const adminEmail = sessionUser?.claims?.email;
      const { email, notes } = req.body as { email: string; notes?: string };
      
      if (!email || !email.includes("@")) {
        return res.status(400).json({ error: "Valid email is required" });
      }

      const entry = await authStorage.addToAllowlist({
        email: email.toLowerCase(),
        notes,
        invitedBy: adminId,
        invitedByEmail: adminEmail,
      });

      await createAuditLog(
        adminId!,
        adminEmail || null,
        "invite_user",
        undefined,
        email,
        { notes },
        req.ip
      );

      res.json(entry);
    } catch (error: any) {
      if (error?.code === "23505") {
        return res.status(400).json({ error: "Email already in allowlist" });
      }
      console.error("Error adding to allowlist:", error);
      res.status(500).json({ error: "Failed to add to allowlist" });
    }
  });

  /**
   * PATCH /api/admin/allowlist/:id
   * Updates an allowlist entry status (revoke or reinstate).
   * 
   * Request body:
   * - status: New status ("pending", "accepted", or "revoked")
   */
  app.patch("/api/admin/allowlist/:id", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const sessionUser = req.user as { claims?: { sub?: string; email?: string } };
      const adminId = sessionUser?.claims?.sub;
      const adminEmail = sessionUser?.claims?.email;
      const { status } = req.body as { status: "pending" | "accepted" | "revoked" };
      
      if (!status || !["pending", "accepted", "revoked"].includes(status)) {
        return res.status(400).json({ error: "Valid status is required" });
      }

      await authStorage.updateAllowlistStatus(req.params.id, status);

      await createAuditLog(
        adminId!,
        adminEmail || null,
        status === "revoked" ? "revoke_invite" : "update_invite",
        undefined,
        undefined,
        { entryId: req.params.id, status },
        req.ip
      );

      res.json({ success: true });
    } catch (error) {
      console.error("Error updating allowlist:", error);
      res.status(500).json({ error: "Failed to update allowlist entry" });
    }
  });

  /**
   * DELETE /api/admin/allowlist/:id
   * Removes an entry from the allowlist entirely.
   */
  app.delete("/api/admin/allowlist/:id", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const sessionUser = req.user as { claims?: { sub?: string; email?: string } };
      const adminId = sessionUser?.claims?.sub;
      const adminEmail = sessionUser?.claims?.email;

      await authStorage.removeFromAllowlist(req.params.id);

      await createAuditLog(
        adminId!,
        adminEmail || null,
        "delete_invite",
        undefined,
        undefined,
        { entryId: req.params.id },
        req.ip
      );

      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting from allowlist:", error);
      res.status(500).json({ error: "Failed to delete from allowlist" });
    }
  });

  /**
   * POST /api/admin/test-email
   * Sends a test email to verify Resend integration is working.
   * Admin-only endpoint.
   * 
   * Request body:
   * - email: Target email address to send test to
   */
  app.post("/api/admin/test-email", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { email } = req.body;
      
      if (!email || typeof email !== "string") {
        return res.status(400).json({ error: "Email address is required" });
      }
      
      const { sendTestEmail } = await import("./services/email");
      const result = await sendTestEmail(email);
      
      if (!result.success) {
        return res.status(500).json({ 
          success: false, 
          error: result.error,
          message: "Failed to send test email. Check that your Resend API key is valid and your domain is verified."
        });
      }
      
      res.json({ 
        success: true, 
        resendId: result.resendId,
        message: `Test email sent successfully to ${email}` 
      });
    } catch (error) {
      console.error("Error sending test email:", error);
      res.status(500).json({ error: "Failed to send test email" });
    }
  });

  /**
   * GET /api/admin/market-bet-stats
   * Returns bet statistics for each market (total bets, fresh account bets).
   * Used by the resolve markets admin page.
   */
  app.get("/api/admin/market-bet-stats", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const stats = await storage.getMarketBetStats();
      res.json(stats);
    } catch (error) {
      console.error("Error fetching market bet stats:", error);
      res.status(500).json({ error: "Failed to fetch market bet stats" });
    }
  });

  /**
   * POST /api/admin/markets/:id/resolve
   * Manually marks a market as resolved with a specific outcome.
   * Admin-only endpoint for testing market resolution.
   * 
   * Request body:
   * - outcome: The winning outcome (e.g., "YES", "NO", or specific outcome text)
   * - resolved_at: Optional timestamp (defaults to now)
   */
  app.post("/api/admin/markets/:id/resolve", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const marketId = req.params.id;
      const { outcome, resolved_at } = req.body;
      
      if (!outcome || typeof outcome !== "string") {
        return res.status(400).json({ error: "Outcome is required" });
      }
      
      const resolvedAt = resolved_at ? new Date(resolved_at) : new Date();
      
      if (isNaN(resolvedAt.getTime())) {
        return res.status(400).json({ error: "Invalid resolved_at timestamp" });
      }
      
      const result = await storage.resolveMarket(marketId, {
        winningOutcome: outcome,
        resolvedAt,
        resolutionSource: "admin_manual"
      });
      
      const sessionUser = req.user as { claims?: { sub?: string; email?: string } };
      const adminId = sessionUser?.claims?.sub;
      const adminEmail = sessionUser?.claims?.email;
      
      await createAuditLog(
        adminId!,
        adminEmail || null,
        "resolve_market",
        undefined,
        undefined,
        { marketId, outcome, resolvedAt: resolvedAt.toISOString() },
        req.ip
      );
      
      res.json({
        success: true,
        market: result.market,
        outcome: result.outcome,
        message: `Market ${marketId} resolved with outcome: ${outcome}`
      });
    } catch (error) {
      console.error("Error resolving market:", error);
      if (error instanceof Error && error.message === "Market not found") {
        return res.status(404).json({ error: "Market not found" });
      }
      res.status(500).json({ error: "Failed to resolve market" });
    }
  });
}
