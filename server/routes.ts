import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import type { FilterOptions, Platform, AlertConditionType, AlertComparator } from "@shared/schema";
import { FEATURE_ACCESS, type SubscriptionTier } from "@shared/models/auth";
import { setupAuth, registerAuthRoutes, isAuthenticated } from "./replit_integrations/auth";
import { registerAdminRoutes } from "./adminRoutes";
import { randomUUID } from "crypto";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Setup authentication BEFORE other routes
  await setupAuth(app);
  registerAuthRoutes(app);
  
  // Register admin routes
  registerAdminRoutes(app);
  
  // Stats require authentication
  app.get("/api/stats", isAuthenticated, async (req, res) => {
    try {
      const stats = await storage.getStats();
      res.json(stats);
    } catch (error) {
      console.error("Error fetching stats:", error);
      res.status(500).json({ error: "Failed to fetch stats" });
    }
  });

  // Markets are public data
  app.get("/api/markets", async (req, res) => {
    try {
      const { platform, category, sort, limit } = req.query;
      
      const markets = await storage.getMarkets({
        platform: platform as Platform | "all" | undefined,
        category: category as string | undefined,
        sortBy: sort as string | undefined,
        limit: limit ? parseInt(limit as string) : undefined,
      });
      
      res.json(markets);
    } catch (error) {
      console.error("Error fetching markets:", error);
      res.status(500).json({ error: "Failed to fetch markets" });
    }
  });

  app.get("/api/markets/:id", async (req, res) => {
    try {
      const market = await storage.getMarket(req.params.id);
      if (!market) {
        return res.status(404).json({ error: "Market not found" });
      }
      res.json(market);
    } catch (error) {
      console.error("Error fetching market:", error);
      res.status(500).json({ error: "Failed to fetch market" });
    }
  });

  // Bets require authentication - sensitive trading data
  app.get("/api/bets", isAuthenticated, async (req, res) => {
    try {
      const { platform, accountAgeMin, accountAgeMax, accountAgeHoursMax, minBetSize, sortBy, sortOrder, limit, isFirstBet } = req.query;
      
      const filters: FilterOptions & { limit?: number; isFirstBet?: boolean } = {
        platform: (platform as Platform | "all") || "all",
        accountAgeMin: accountAgeMin ? parseInt(accountAgeMin as string) : 1,
        accountAgeMax: accountAgeMax ? parseInt(accountAgeMax as string) : 28,
        accountAgeHoursMax: accountAgeHoursMax ? parseInt(accountAgeHoursMax as string) : undefined,
        minBetSize: minBetSize ? parseInt(minBetSize as string) : 0,
        sortBy: (sortBy as FilterOptions["sortBy"]) || "timestamp",
        sortOrder: (sortOrder as FilterOptions["sortOrder"]) || "desc",
        limit: limit ? parseInt(limit as string) : undefined,
        isFirstBet: isFirstBet === "true" ? true : undefined,
      };
      
      const bets = await storage.getBets(filters);
      res.json(bets);
    } catch (error) {
      console.error("Error fetching bets:", error);
      res.status(500).json({ error: "Failed to fetch bets" });
    }
  });

  app.get("/api/bets/:id", isAuthenticated, async (req, res) => {
    try {
      const bet = await storage.getBet(req.params.id);
      if (!bet) {
        return res.status(404).json({ error: "Bet not found" });
      }
      res.json(bet);
    } catch (error) {
      console.error("Error fetching bet:", error);
      res.status(500).json({ error: "Failed to fetch bet" });
    }
  });

  // Tracked users require authentication - sensitive user data
  app.get("/api/users", isAuthenticated, async (req, res) => {
    try {
      const { platform } = req.query;
      
      const users = await storage.getTrackedUsers({
        platform: platform as Platform | "all" | undefined,
      });
      
      res.json(users);
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ error: "Failed to fetch users" });
    }
  });

  app.get("/api/users/:id", isAuthenticated, async (req, res) => {
    try {
      const user = await storage.getTrackedUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ error: "Failed to fetch user" });
    }
  });

  app.post("/api/users/:id/follow", isAuthenticated, async (req, res) => {
    try {
      const user = await storage.getTrackedUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      const updatedUser = user.isFollowed 
        ? await storage.unfollowUser(req.params.id)
        : await storage.followUser(req.params.id);
      
      res.json(updatedUser);
    } catch (error) {
      console.error("Error following user:", error);
      res.status(500).json({ error: "Failed to follow user" });
    }
  });

  // Alert routes - all protected with authentication
  app.get("/api/alerts", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const alerts = await storage.getAlerts(userId);
      res.json(alerts);
    } catch (error) {
      console.error("Error fetching alerts:", error);
      res.status(500).json({ error: "Failed to fetch alerts" });
    }
  });

  app.post("/api/alerts", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const { name, description, conditions } = req.body;
      
      if (!name || !conditions || !Array.isArray(conditions) || conditions.length === 0) {
        return res.status(400).json({ error: "Name and at least one condition are required" });
      }
      
      const alertId = randomUUID();
      const alertConditions = conditions.map((c: { conditionType: AlertConditionType; comparator: AlertComparator; value: string }) => ({
        id: randomUUID(),
        alertId,
        conditionType: c.conditionType,
        comparator: c.comparator,
        value: c.value
      }));
      
      const alert = await storage.createAlert(
        { id: alertId, userId, name, description },
        alertConditions
      );
      
      res.status(201).json(alert);
    } catch (error) {
      console.error("Error creating alert:", error);
      res.status(500).json({ error: "Failed to create alert" });
    }
  });

  app.get("/api/alerts/:id", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const alert = await storage.getAlert(req.params.id);
      
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      
      if (alert.userId !== userId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      res.json(alert);
    } catch (error) {
      console.error("Error fetching alert:", error);
      res.status(500).json({ error: "Failed to fetch alert" });
    }
  });

  app.patch("/api/alerts/:id", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const alert = await storage.getAlert(req.params.id);
      
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      
      if (alert.userId !== userId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const { name, description, isActive } = req.body;
      const updated = await storage.updateAlert(req.params.id, { name, description, isActive });
      res.json(updated);
    } catch (error) {
      console.error("Error updating alert:", error);
      res.status(500).json({ error: "Failed to update alert" });
    }
  });

  app.delete("/api/alerts/:id", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const alert = await storage.getAlert(req.params.id);
      
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      
      if (alert.userId !== userId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      await storage.deleteAlert(req.params.id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting alert:", error);
      res.status(500).json({ error: "Failed to delete alert" });
    }
  });

  app.post("/api/alerts/:id/toggle", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const alert = await storage.getAlert(req.params.id);
      
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      
      if (alert.userId !== userId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      const toggled = await storage.toggleAlert(req.params.id);
      res.json(toggled);
    } catch (error) {
      console.error("Error toggling alert:", error);
      res.status(500).json({ error: "Failed to toggle alert" });
    }
  });

  // Backtest an alert against historical data
  app.post("/api/alerts/:id/backtest", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const alert = await storage.getAlert(req.params.id);
      
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      
      if (alert.userId !== userId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      // Get all bets for backtesting
      const allBets = await storage.getBets({
        platform: "all",
        accountAgeMin: 0,
        accountAgeMax: 365,
        minBetSize: 0,
        sortBy: "timestamp",
        sortOrder: "desc",
        limit: 1000
      });
      
      // Filter bets that match all conditions
      const matchingBets = allBets.filter(bet => {
        return alert.conditions.every(condition => {
          const { conditionType, comparator, value } = condition;
          let betValue: number | string;
          
          switch (conditionType) {
            case "platform":
              betValue = bet.platform;
              break;
            case "category":
              betValue = "";
              break;
            case "accountAgeHours":
              betValue = bet.accountAgeHours ?? (bet.accountAgeDays ?? 0) * 24;
              break;
            case "betAmount":
              betValue = bet.amount;
              break;
            case "marketId":
              betValue = bet.marketId;
              break;
            case "userId":
              betValue = bet.userId;
              break;
            default:
              return true;
          }
          
          const numericValue = Number(value);
          const numericBetValue = typeof betValue === "number" ? betValue : Number(betValue);
          
          switch (comparator) {
            case "equals":
              return String(betValue).toLowerCase() === String(value).toLowerCase();
            case "notEquals":
              return String(betValue).toLowerCase() !== String(value).toLowerCase();
            case "lessThan":
              return numericBetValue < numericValue;
            case "lessThanOrEqual":
              return numericBetValue <= numericValue;
            case "greaterThan":
              return numericBetValue > numericValue;
            case "greaterThanOrEqual":
              return numericBetValue >= numericValue;
            default:
              return true;
          }
        });
      });
      
      // Calculate stats
      const totalVolume = matchingBets.reduce((sum, bet) => sum + bet.amount, 0);
      const avgBetSize = matchingBets.length > 0 ? totalVolume / matchingBets.length : 0;
      const yesBets = matchingBets.filter(b => b.side === "YES").length;
      const noBets = matchingBets.filter(b => b.side === "NO").length;
      
      res.json({
        matchCount: matchingBets.length,
        totalBets: allBets.length,
        totalVolume,
        avgBetSize,
        yesBets,
        noBets,
        matchingBets: matchingBets.slice(0, 10), // Return first 10 matches for preview
      });
    } catch (error) {
      console.error("Error backtesting alert:", error);
      res.status(500).json({ error: "Failed to backtest alert" });
    }
  });

  // Alert notifications routes
  app.get("/api/alert-notifications", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const { alertId, isRead } = req.query;
      
      const notifications = await storage.getAlertNotifications(userId, {
        alertId: alertId as string | undefined,
        isRead: isRead === "true" ? true : isRead === "false" ? false : undefined
      });
      
      res.json(notifications);
    } catch (error) {
      console.error("Error fetching notifications:", error);
      res.status(500).json({ error: "Failed to fetch notifications" });
    }
  });

  app.get("/api/alert-notifications/count", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const count = await storage.getUnreadNotificationCount(userId);
      res.json({ count });
    } catch (error) {
      console.error("Error fetching notification count:", error);
      res.status(500).json({ error: "Failed to fetch notification count" });
    }
  });

  app.patch("/api/alert-notifications/:id/read", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      
      const userNotifications = await storage.getAlertNotifications(userId);
      const notificationExists = userNotifications.some(n => n.id === req.params.id);
      
      if (!notificationExists) {
        return res.status(404).json({ error: "Notification not found" });
      }
      
      const notification = await storage.markNotificationRead(req.params.id);
      if (!notification) {
        return res.status(404).json({ error: "Notification not found" });
      }
      res.json(notification);
    } catch (error) {
      console.error("Error marking notification read:", error);
      res.status(500).json({ error: "Failed to mark notification read" });
    }
  });
  
  // Subscription/feature access route
  app.get("/api/subscription", isAuthenticated, async (req, res) => {
    try {
      const user = req.user as { id: string };
      const userInfo = await storage.getUser(user.id);
      
      const tier: SubscriptionTier = (userInfo?.subscriptionTier as SubscriptionTier) || "free";
      const features = FEATURE_ACCESS[tier];
      
      res.json({
        tier,
        features,
        referralCode: userInfo?.referralCode || null,
        expiresAt: userInfo?.subscriptionExpiresAt || null,
        status: userInfo?.subscriptionStatus || null,
        stripeCustomerId: userInfo?.stripeCustomerId || null,
        stripeSubscriptionId: userInfo?.stripeSubscriptionId || null,
      });
    } catch (error) {
      console.error("Error fetching subscription:", error);
      res.status(500).json({ error: "Failed to fetch subscription" });
    }
  });

  // Payment routes - Stripe integration
  app.get("/api/subscription/plans", async (req, res) => {
    try {
      const { SUBSCRIPTION_PLANS } = await import("@shared/models/subscription");
      res.json(SUBSCRIPTION_PLANS);
    } catch (error) {
      console.error("Error fetching subscription plans:", error);
      res.status(500).json({ error: "Failed to fetch subscription plans" });
    }
  });

  app.post("/api/subscription/checkout", isAuthenticated, async (req, res) => {
    try {
      const { isStripeConfigured, createCheckoutSession } = await import("./services/payment");
      
      if (!isStripeConfigured()) {
        return res.status(503).json({ 
          error: "Payment processing is not configured",
          message: "Please contact support to set up payment processing" 
        });
      }

      const userId = (req.user as { id: string }).id;
      const userInfo = await storage.getUser(userId);
      
      if (!userInfo) {
        return res.status(404).json({ error: "User not found" });
      }

      const { planId, billingInterval, successUrl, cancelUrl } = req.body;

      if (!planId || !billingInterval) {
        return res.status(400).json({ error: "Missing required fields: planId and billingInterval" });
      }

      const result = await createCheckoutSession(userInfo, {
        planId,
        billingInterval,
        successUrl: successUrl || `${req.headers.origin}/settings?checkout=success`,
        cancelUrl: cancelUrl || `${req.headers.origin}/upgrade?checkout=cancelled`,
      });

      res.json(result);
    } catch (error) {
      console.error("Error creating checkout session:", error);
      res.status(500).json({ error: "Failed to create checkout session" });
    }
  });

  app.post("/api/subscription/cancel", isAuthenticated, async (req, res) => {
    try {
      const { isStripeConfigured, cancelSubscription } = await import("./services/payment");
      
      if (!isStripeConfigured()) {
        return res.status(503).json({ error: "Payment processing is not configured" });
      }

      const userId = (req.user as { id: string }).id;
      const userInfo = await storage.getUser(userId);
      
      if (!userInfo) {
        return res.status(404).json({ error: "User not found" });
      }

      if (!userInfo.stripeSubscriptionId) {
        return res.status(400).json({ error: "No active subscription to cancel" });
      }

      const result = await cancelSubscription(userInfo);
      res.json(result);
    } catch (error) {
      console.error("Error canceling subscription:", error);
      res.status(500).json({ error: "Failed to cancel subscription" });
    }
  });

  app.post("/api/subscription/reactivate", isAuthenticated, async (req, res) => {
    try {
      const { isStripeConfigured, reactivateSubscription } = await import("./services/payment");
      
      if (!isStripeConfigured()) {
        return res.status(503).json({ error: "Payment processing is not configured" });
      }

      const userId = (req.user as { id: string }).id;
      const userInfo = await storage.getUser(userId);
      
      if (!userInfo) {
        return res.status(404).json({ error: "User not found" });
      }

      if (!userInfo.stripeSubscriptionId) {
        return res.status(400).json({ error: "No subscription to reactivate" });
      }

      const result = await reactivateSubscription(userInfo);
      res.json({ success: result });
    } catch (error) {
      console.error("Error reactivating subscription:", error);
      res.status(500).json({ error: "Failed to reactivate subscription" });
    }
  });

  app.get("/api/subscription/status", isAuthenticated, async (req, res) => {
    try {
      const { isStripeConfigured } = await import("./services/payment");
      
      res.json({
        stripeConfigured: isStripeConfigured(),
        webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      });
    } catch (error) {
      console.error("Error checking payment status:", error);
      res.status(500).json({ error: "Failed to check payment status" });
    }
  });

  // Stripe webhook endpoint (must use raw body)
  app.post("/api/webhooks/stripe", async (req, res) => {
    try {
      const { handleWebhookEvent } = await import("./services/payment");
      
      const signature = req.headers["stripe-signature"] as string;
      
      if (!signature) {
        return res.status(400).json({ error: "Missing Stripe signature" });
      }

      // Note: Express body-parser needs to be configured to preserve raw body for webhooks
      const rawBody = (req as any).rawBody || JSON.stringify(req.body);
      
      const result = await handleWebhookEvent(rawBody, signature);
      
      if (!result.received) {
        return res.status(400).json({ error: result.error });
      }

      res.json({ received: true, type: result.type });
    } catch (error) {
      console.error("Error processing webhook:", error);
      res.status(500).json({ error: "Failed to process webhook" });
    }
  });

  // Wallet cluster routes - require authentication for sensitive data
  app.get("/api/clusters", isAuthenticated, async (req, res) => {
    try {
      const clusters = await storage.getWalletClusters();
      res.json(clusters);
    } catch (error) {
      console.error("Error fetching clusters:", error);
      res.status(500).json({ error: "Failed to fetch clusters" });
    }
  });
  
  app.get("/api/clusters/:id", isAuthenticated, async (req, res) => {
    try {
      const cluster = await storage.getWalletCluster(req.params.id);
      if (!cluster) {
        return res.status(404).json({ error: "Cluster not found" });
      }
      res.json(cluster);
    } catch (error) {
      console.error("Error fetching cluster:", error);
      res.status(500).json({ error: "Failed to fetch cluster" });
    }
  });

  return httpServer;
}
