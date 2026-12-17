/**
 * @file server/myTrades/routes.ts
 * @description My Trades API (signed-in only).
 * - GET  /api/my-trades       positions, settled P&L, totals, sync status
 * - POST /api/my-trades/sync  "Sync now": runs syncMyTrades() and waits
 */

import type { Express, RequestHandler } from "express";
import { syncMyTrades } from "../services/kalshiSync";
import { buildMyTrades } from "./view";

export function registerMyTradesRoutes(app: Express, requireAuth: RequestHandler): void {
  app.get("/api/my-trades", requireAuth, async (_req, res) => {
    try {
      res.json(await buildMyTrades());
    } catch (err) {
      console.error("[my-trades] load failed:", (err as Error).message);
      res.status(500).json({ error: "Couldn't load My Trades" });
    }
  });

  app.post("/api/my-trades/sync", requireAuth, async (_req, res) => {
    const result = await syncMyTrades({ trigger: "manual" });
    if (result.status === "error") return res.status(502).json({ error: result.error, counts: result.counts });
    res.json(result);
  });
}
