import type { Express, Request, Response, NextFunction } from "express";
import { storage } from "./storage";
import { isAuthenticated } from "./replit_integrations/auth";
import { authStorage } from "./replit_integrations/auth/storage";
import type { GiftDuration } from "@shared/models/subscription";

export async function isAdmin(req: Request, res: Response, next: NextFunction) {
  const sessionUser = req.user as { claims?: { sub?: string } } | undefined;
  
  if (!sessionUser?.claims?.sub) {
    return res.status(401).json({ error: "Authentication required" });
  }
  
  try {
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
    console.error("Failed to create audit log:", error);
  }
}

export function registerAdminRoutes(app: Express): void {
  
  app.get("/api/admin/users", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { search, role, tier, page = "1", limit = "20" } = req.query;
      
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

  app.post("/api/admin/users/:id/gift", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const adminUser = req.user as { id: string; email?: string };
      const { duration, notes } = req.body as { duration: GiftDuration; notes?: string };
      const targetUserId = req.params.id;
      
      if (!duration) {
        return res.status(400).json({ error: "Duration is required" });
      }
      
      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }

      let giftExpiresAt: Date | null = null;
      if (duration !== -1) {
        giftExpiresAt = new Date();
        giftExpiresAt.setDate(giftExpiresAt.getDate() + duration);
      }

      const updatedUser = await storage.giftProToUser(targetUserId, {
        giftedBy: adminUser.id,
        giftExpiresAt,
        giftNotes: notes,
      });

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

  app.post("/api/admin/users/:id/revoke-gift", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const adminUser = req.user as { id: string; email?: string };
      const targetUserId = req.params.id;
      
      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }

      if (!targetUser.isGifted) {
        return res.status(400).json({ error: "User does not have a gifted subscription" });
      }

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

  app.patch("/api/admin/users/:id/role", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const adminUser = req.user as { id: string; email?: string };
      const { role } = req.body as { role: "user" | "admin" };
      const targetUserId = req.params.id;
      
      if (!role || !["user", "admin"].includes(role)) {
        return res.status(400).json({ error: "Valid role is required (user or admin)" });
      }

      if (targetUserId === adminUser.id) {
        return res.status(400).json({ error: "Cannot change your own role" });
      }
      
      const targetUser = await storage.getUser(targetUserId);
      if (!targetUser) {
        return res.status(404).json({ error: "User not found" });
      }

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

  app.get("/api/admin/metrics", isAuthenticated, isAdmin, async (_req, res) => {
    try {
      const metrics = await storage.getAdminMetrics();
      res.json(metrics);
    } catch (error) {
      console.error("Error fetching admin metrics:", error);
      res.status(500).json({ error: "Failed to fetch metrics" });
    }
  });

  app.get("/api/admin/audit-logs", isAuthenticated, isAdmin, async (req, res) => {
    try {
      const { page = "1", limit = "50", action, adminId } = req.query;
      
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

  app.get("/api/admin/check", isAuthenticated, async (req, res) => {
    try {
      const sessionUser = req.user as { claims?: { sub?: string } } | undefined;
      const userId = sessionUser?.claims?.sub;
      
      if (!userId) {
        return res.json({ isAdmin: false });
      }
      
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
