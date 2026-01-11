import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import type { FilterOptions, Platform } from "@shared/schema";
import { setupAuth, registerAuthRoutes, isAuthenticated } from "./replit_integrations/auth";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Setup authentication BEFORE other routes
  await setupAuth(app);
  registerAuthRoutes(app);
  
  app.get("/api/stats", async (req, res) => {
    try {
      const stats = await storage.getStats();
      res.json(stats);
    } catch (error) {
      console.error("Error fetching stats:", error);
      res.status(500).json({ error: "Failed to fetch stats" });
    }
  });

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

  app.get("/api/bets", async (req, res) => {
    try {
      const { platform, accountAgeMin, accountAgeMax, minBetSize, sortBy, sortOrder, limit } = req.query;
      
      const filters: FilterOptions & { limit?: number } = {
        platform: (platform as Platform | "all") || "all",
        accountAgeMin: accountAgeMin ? parseInt(accountAgeMin as string) : 1,
        accountAgeMax: accountAgeMax ? parseInt(accountAgeMax as string) : 28,
        minBetSize: minBetSize ? parseInt(minBetSize as string) : 0,
        sortBy: (sortBy as FilterOptions["sortBy"]) || "timestamp",
        sortOrder: (sortOrder as FilterOptions["sortOrder"]) || "desc",
        limit: limit ? parseInt(limit as string) : undefined,
      };
      
      const bets = await storage.getBets(filters);
      res.json(bets);
    } catch (error) {
      console.error("Error fetching bets:", error);
      res.status(500).json({ error: "Failed to fetch bets" });
    }
  });

  app.get("/api/bets/:id", async (req, res) => {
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

  app.get("/api/users", async (req, res) => {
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

  app.get("/api/users/:id", async (req, res) => {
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

  return httpServer;
}
