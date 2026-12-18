/**
 * @file server/routes.ts
 * @description Main API route registration for the MarketPulse platform.
 * 
 * This module registers all RESTful API endpoints for the application including:
 * - Authentication routes (via Replit Auth integration)
 * - Market data endpoints (public and authenticated)
 * - Bet tracking endpoints (authenticated)
 * - User tracking endpoints (authenticated)
 * - Alert management CRUD endpoints (authenticated)
 * - Subscription and payment routes (Stripe integration)
 * - Wallet cluster analysis endpoints (authenticated)
 * 
 * All sensitive data endpoints require authentication via the isAuthenticated middleware.
 * Admin routes are registered separately via registerAdminRoutes.
 */

import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import type { FilterOptions, Platform, AlertConditionType, AlertComparator } from "@shared/schema";
import { FEATURE_ACCESS, type SubscriptionTier } from "@shared/models/auth";
import { setupAuth, registerAuthRoutes, isAuthenticated } from "./replit_integrations/auth";
import { registerAdminRoutes } from "./adminRoutes";
import { registerMarketEdgeRoutes } from "./marketEdge/routes";
import { registerMyTradesRoutes } from "./myTrades/routes";
import { registerPicksRoutes } from "./picks/routes";
import { randomUUID } from "crypto";
import { z } from "zod";

/**
 * Registers all API routes with the Express application.
 * 
 * @param httpServer - The HTTP server instance
 * @param app - The Express application instance
 * @returns Promise<Server> - The configured HTTP server
 * 
 * @example
 * const httpServer = createServer(app);
 * await registerRoutes(httpServer, app);
 */
export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Setup authentication BEFORE other routes
  // setupAuth: Configures Passport.js with Replit OIDC strategy
  await setupAuth(app);
  
  // registerAuthRoutes: Adds /api/auth/user endpoint
  registerAuthRoutes(app);
  
  // registerAdminRoutes: Adds admin panel endpoints under /api/admin/*
  registerAdminRoutes(app);

  // Market Edge: Kalshi scanner (read-only)
  registerMarketEdgeRoutes(app, isAuthenticated);
  registerMyTradesRoutes(app, isAuthenticated);
  registerPicksRoutes(app, isAuthenticated);
  
  /**
   * GET /api/stats
   * Returns dashboard statistics for tracked users and bets.
   * Requires authentication.
   */
  app.get("/api/stats", isAuthenticated, async (req, res) => {
    try {
      // storage.getStats: Returns aggregated statistics
      // Output: { totalTrackedUsers, totalBetsToday, totalVolumeToday, avgAccountAge, topBetAmount, activePlatforms }
      const stats = await storage.getStats();
      res.json(stats);
    } catch (error) {
      console.error("Error fetching stats:", error);
      res.status(500).json({ error: "Failed to fetch stats" });
    }
  });

  /**
   * GET /api/markets
   * Returns list of prediction markets with optional filtering.
   * Public endpoint - no authentication required.
   * 
   * Query params:
   * - platform: Filter by platform (polymarket, kalshi, or all)
   * - category: Filter by market category
   * - sort: Sort field
   * - limit: Maximum results to return
   */
  app.get("/api/markets", async (req, res) => {
    try {
      const { platform, category, sort, limit } = req.query;
      
      // storage.getMarkets: Fetches markets with optional filters
      // Input: { platform, category, sortBy, limit }
      // Output: Array of Market objects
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

  /**
   * GET /api/markets/:id
   * Returns a single market by ID.
   * Public endpoint.
   */
  app.get("/api/markets/:id", async (req, res) => {
    try {
      // storage.getMarket: Fetches a single market by ID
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

  /**
   * GET /api/bets
   * Returns bets with comprehensive filtering options.
   * Requires authentication - sensitive trading data.
   * 
   * Query params:
   * - platform: Filter by platform
   * - accountAgeMin/Max: Account age range in days
   * - accountAgeHoursMax: Maximum account age in hours (for fresh accounts filter)
   * - minBetSize: Minimum bet amount
   * - sortBy/sortOrder: Sorting options
   * - limit: Maximum results
   * - isFirstBet: Filter for first-time bets only
   */
  app.get("/api/bets", isAuthenticated, async (req, res) => {
    try {
      const { platform, accountAgeMin, accountAgeMax, accountAgeHoursMax, minBetSize, sortBy, sortOrder, limit, isFirstBet } = req.query;
      
      // Build filter options from query parameters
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
      
      // storage.getBets: Fetches bets with filters
      // Input: FilterOptions
      // Output: Array of Bet objects
      const bets = await storage.getBets(filters);
      res.json(bets);
    } catch (error) {
      console.error("Error fetching bets:", error);
      res.status(500).json({ error: "Failed to fetch bets" });
    }
  });

  /**
   * GET /api/bets/:id
   * Returns a single bet by ID.
   * Requires authentication.
   */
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

  /**
   * GET /api/users
   * Returns tracked prediction market users.
   * Requires authentication - sensitive user data.
   * 
   * Query params:
   * - platform: Filter by platform
   */
  app.get("/api/users", isAuthenticated, async (req, res) => {
    try {
      const { platform } = req.query;
      
      // storage.getTrackedUsers: Fetches tracked prediction market users
      // Input: { platform }
      // Output: Array of TrackedUser objects
      const users = await storage.getTrackedUsers({
        platform: platform as Platform | "all" | undefined,
      });
      
      res.json(users);
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ error: "Failed to fetch users" });
    }
  });

  /**
   * GET /api/users/:id
   * Returns a single tracked user by ID.
   * Requires authentication.
   */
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

  /**
   * POST /api/users/:id/follow
   * Toggles follow status for a tracked user.
   * Requires authentication.
   */
  app.post("/api/users/:id/follow", isAuthenticated, async (req, res) => {
    try {
      const user = await storage.getTrackedUser(req.params.id);
      if (!user) {
        return res.status(404).json({ error: "User not found" });
      }
      
      // Toggle follow status
      const updatedUser = user.isFollowed 
        ? await storage.unfollowUser(req.params.id)
        : await storage.followUser(req.params.id);
      
      res.json(updatedUser);
    } catch (error) {
      console.error("Error following user:", error);
      res.status(500).json({ error: "Failed to follow user" });
    }
  });

  // ============================================
  // ALERT MANAGEMENT ROUTES
  // All protected with authentication
  // ============================================

  /**
   * GET /api/alerts
   * Returns all alerts for the authenticated user.
   */
  app.get("/api/alerts", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      // storage.getAlerts: Fetches alerts for a user
      // Input: userId
      // Output: Array of AlertWithConditions objects
      const alerts = await storage.getAlerts(userId);
      res.json(alerts);
    } catch (error) {
      console.error("Error fetching alerts:", error);
      res.status(500).json({ error: "Failed to fetch alerts" });
    }
  });

  /**
   * POST /api/alerts
   * Creates a new alert with conditions.
   * 
   * Request body:
   * - name: Alert name
   * - description: Optional description
   * - conditions: Array of { conditionType, comparator, value }
   */
  app.post("/api/alerts", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const { name, description, conditions } = req.body;
      
      // Validate required fields
      if (!name || !conditions || !Array.isArray(conditions) || conditions.length === 0) {
        return res.status(400).json({ error: "Name and at least one condition are required" });
      }
      
      // Generate IDs for alert and conditions
      const alertId = randomUUID();
      const alertConditions = conditions.map((c: { conditionType: AlertConditionType; comparator: AlertComparator; value: string }) => ({
        id: randomUUID(),
        alertId,
        conditionType: c.conditionType,
        comparator: c.comparator,
        value: c.value
      }));
      
      // storage.createAlert: Creates alert with conditions
      // Input: { id, userId, name, description }, conditions array
      // Output: AlertWithConditions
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

  /**
   * GET /api/alerts/:id
   * Returns a single alert by ID.
   * Validates ownership before returning.
   */
  app.get("/api/alerts/:id", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      const alert = await storage.getAlert(req.params.id);
      
      if (!alert) {
        return res.status(404).json({ error: "Alert not found" });
      }
      
      // Verify ownership
      if (alert.userId !== userId) {
        return res.status(403).json({ error: "Access denied" });
      }
      
      res.json(alert);
    } catch (error) {
      console.error("Error fetching alert:", error);
      res.status(500).json({ error: "Failed to fetch alert" });
    }
  });

  /**
   * PATCH /api/alerts/:id
   * Updates an existing alert.
   * Validates ownership before updating.
   */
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

  /**
   * DELETE /api/alerts/:id
   * Deletes an alert.
   * Validates ownership before deleting.
   */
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

  /**
   * POST /api/alerts/:id/toggle
   * Toggles the active status of an alert.
   */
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

  /**
   * POST /api/alerts/:id/backtest
   * Backtests an alert against historical data.
   * Returns statistics about matching bets.
   */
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
      
      // Fetch historical bets for backtesting
      const allBets = await storage.getBets({
        platform: "all",
        accountAgeMin: 0,
        accountAgeMax: 365,
        minBetSize: 0,
        sortBy: "timestamp",
        sortOrder: "desc",
        limit: 1000
      });
      
      // Evaluate each bet against alert conditions
      const matchingBets = allBets.filter(bet => {
        return alert.conditions.every(condition => {
          const { conditionType, comparator, value } = condition;
          let betValue: number | string;
          
          // Extract the relevant value from the bet based on condition type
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
          
          // Apply comparator logic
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
      
      // Calculate backtest statistics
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

  // ============================================
  // ALERT NOTIFICATION ROUTES
  // ============================================

  /**
   * GET /api/alert-notifications
   * Returns alert notifications for the authenticated user.
   * 
   * Query params:
   * - alertId: Filter by specific alert
   * - isRead: Filter by read status
   */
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

  /**
   * GET /api/alert-notifications/count
   * Returns count of unread notifications.
   */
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

  /**
   * PATCH /api/alert-notifications/:id/read
   * Marks a notification as read.
   */
  app.patch("/api/alert-notifications/:id/read", isAuthenticated, async (req, res) => {
    try {
      const userId = (req.user as { id: string }).id;
      
      // Verify notification belongs to user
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
  
  // ============================================
  // SUBSCRIPTION & PAYMENT ROUTES
  // ============================================

  /**
   * GET /api/subscription
   * Returns current user's subscription info and feature access.
   */
  app.get("/api/subscription", isAuthenticated, async (req, res) => {
    try {
      // Extract user ID from session claims (same pattern as adminRoutes)
      const sessionUser = req.user as { claims?: { sub?: string } } | undefined;
      const userId = sessionUser?.claims?.sub;
      
      if (!userId) {
        return res.status(401).json({ error: "User ID not found in session" });
      }
      
      const userInfo = await storage.getUser(userId);
      
      // Admin users get Pro features automatically ("god mode")
      const isAdmin = userInfo?.role === "admin";
      
      // Determine subscription tier (defaults to "free", but admins always get "pro")
      const tier: SubscriptionTier = isAdmin ? "pro" : ((userInfo?.subscriptionTier as SubscriptionTier) || "free");
      // FEATURE_ACCESS: Maps tier to available features
      const features = FEATURE_ACCESS[tier];
      
      res.json({
        tier,
        features,
        referralCode: userInfo?.referralCode || null,
        expiresAt: userInfo?.subscriptionExpiresAt || null,
        status: userInfo?.subscriptionStatus || null,
        stripeCustomerId: userInfo?.stripeCustomerId || null,
        stripeSubscriptionId: userInfo?.stripeSubscriptionId || null,
        isAdmin, // Include admin flag so frontend knows this is god-mode
      });
    } catch (error) {
      console.error("Error fetching subscription:", error);
      res.status(500).json({ error: "Failed to fetch subscription" });
    }
  });

  /**
   * GET /api/subscription/plans
   * Returns available subscription plans.
   * Public endpoint.
   */
  app.get("/api/subscription/plans", async (req, res) => {
    try {
      // SUBSCRIPTION_PLANS: Defines available subscription tiers and pricing
      const { SUBSCRIPTION_PLANS } = await import("@shared/models/subscription");
      res.json(SUBSCRIPTION_PLANS);
    } catch (error) {
      console.error("Error fetching subscription plans:", error);
      res.status(500).json({ error: "Failed to fetch subscription plans" });
    }
  });

  /**
   * POST /api/subscription/checkout
   * Creates a Stripe checkout session for subscription purchase.
   * 
   * Request body:
   * - planId: The subscription plan ID
   * - billingInterval: "monthly" or "yearly"
   * - successUrl/cancelUrl: Redirect URLs
   */
  app.post("/api/subscription/checkout", isAuthenticated, async (req, res) => {
    try {
      // Import payment service functions
      const { isStripeConfigured, createCheckoutSession } = await import("./services/payment");
      
      const stripeReady = await isStripeConfigured();
      if (!stripeReady) {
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

      // createCheckoutSession: Creates Stripe checkout session
      // Input: user, { planId, billingInterval, successUrl, cancelUrl }
      // Output: { sessionId, url }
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

  /**
   * POST /api/subscription/cancel
   * Cancels the user's active subscription.
   */
  app.post("/api/subscription/cancel", isAuthenticated, async (req, res) => {
    try {
      const { isStripeConfigured, cancelSubscription } = await import("./services/payment");
      
      const stripeReady = await isStripeConfigured();
      if (!stripeReady) {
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

  /**
   * POST /api/subscription/reactivate
   * Reactivates a canceled subscription.
   */
  app.post("/api/subscription/reactivate", isAuthenticated, async (req, res) => {
    try {
      const { isStripeConfigured, reactivateSubscription } = await import("./services/payment");
      
      const stripeReady = await isStripeConfigured();
      if (!stripeReady) {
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

  /**
   * GET /api/subscription/status
   * Returns payment system configuration status.
   */
  app.get("/api/subscription/status", isAuthenticated, async (req, res) => {
    try {
      const { isStripeConfigured } = await import("./services/payment");
      
      const configured = await isStripeConfigured();
      res.json({
        stripeConfigured: configured,
        webhookConfigured: true, // Managed by stripe-replit-sync
      });
    } catch (error) {
      console.error("Error checking payment status:", error);
      res.status(500).json({ error: "Failed to check payment status" });
    }
  });

  // NOTE: Stripe webhook is registered in index.ts at /api/stripe/webhook
  // before express.json() middleware for proper signature verification

  // ============================================
  // USER PREFERENCES ROUTES
  // ============================================

  /**
   * GET /api/user/preferences
   * Returns the current user's notification preferences.
   * Requires authentication.
   */
  app.get("/api/user/preferences", isAuthenticated, async (req, res) => {
    try {
      const sessionUser = req.user as { claims?: { sub?: string } } | undefined;
      const userId = sessionUser?.claims?.sub;
      
      if (!userId) {
        return res.status(401).json({ error: "User ID not found in session" });
      }
      
      const userInfo = await storage.getUser(userId);
      
      if (!userInfo) {
        return res.status(404).json({ error: "User not found" });
      }
      
      res.json({
        emailAlertsEnabled: userInfo.emailAlertsEnabled || false,
        weeklyDigestEnabled: userInfo.weeklyDigestEnabled || false,
      });
    } catch (error) {
      console.error("Error fetching user preferences:", error);
      res.status(500).json({ error: "Failed to fetch preferences" });
    }
  });

  /**
   * PATCH /api/user/preferences
   * Updates the current user's notification preferences.
   * Requires authentication.
   */
  app.patch("/api/user/preferences", isAuthenticated, async (req, res) => {
    try {
      const sessionUser = req.user as { claims?: { sub?: string } } | undefined;
      const userId = sessionUser?.claims?.sub;
      
      if (!userId) {
        return res.status(401).json({ error: "User ID not found in session" });
      }
      
      const preferencesSchema = z.object({
        emailAlertsEnabled: z.boolean().optional(),
        weeklyDigestEnabled: z.boolean().optional(),
      });
      
      const parsed = preferencesSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid preferences data" });
      }
      
      const { emailAlertsEnabled, weeklyDigestEnabled } = parsed.data;
      
      await storage.updateUserPreferences(userId, {
        emailAlertsEnabled,
        weeklyDigestEnabled,
      });
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error updating user preferences:", error);
      res.status(500).json({ error: "Failed to update preferences" });
    }
  });

  // ============================================
  // WALLET CLUSTER ROUTES
  // ============================================

  /**
   * GET /api/clusters
   * Returns all wallet clusters for linked account analysis.
   * Requires authentication.
   */
  app.get("/api/clusters", isAuthenticated, async (req, res) => {
    try {
      const clusters = await storage.getWalletClusters();
      res.json(clusters);
    } catch (error) {
      console.error("Error fetching clusters:", error);
      res.status(500).json({ error: "Failed to fetch clusters" });
    }
  });
  
  /**
   * GET /api/clusters/:id
   * Returns a single wallet cluster by ID.
   * Requires authentication.
   */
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
