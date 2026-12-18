/**
 * @file server/picks/routes.ts
 * @description Pick Scorecard API (signed-in only).
 * - GET  /api/picks       scorecard: summary, by group, calibration, every pick
 * - POST /api/picks/sync  reads the Picks tab, grades, writes grades back
 */

import type { Express, RequestHandler } from "express";
import { buildPicksScorecard, syncPicks } from "./service";

export function registerPicksRoutes(app: Express, requireAuth: RequestHandler): void {
  app.get("/api/picks", requireAuth, async (_req, res) => {
    try {
      res.json(await buildPicksScorecard());
    } catch (err) {
      console.error("[picks] load failed:", (err as Error).message);
      res.status(500).json({ error: "Couldn't load the scorecard" });
    }
  });

  app.post("/api/picks/sync", requireAuth, async (_req, res) => {
    const result = await syncPicks();
    if (result.status === "error") return res.status(502).json(result);
    res.json(result);
  });
}
