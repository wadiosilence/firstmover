/**
 * @file server/marketEdge/routes.ts
 * @description Market Edge API.
 * - GET  /api/market-edge            latest scan + status
 * - POST /api/market-edge/refresh    run a scan now (waits for it)
 * - GET  /api/market-edge/news?q=    3 most recent news results
 */

import type { Express, RequestHandler } from "express";
import { getEdgeStatus, runMarketEdgeScan } from "./service";
import { newsProvider } from "./providers/news";
import { findExclusion } from "./exclusions";

export function registerMarketEdgeRoutes(app: Express, requireAuth: RequestHandler): void {
  app.get("/api/market-edge", requireAuth, (_req, res) => {
    res.json(getEdgeStatus());
  });

  app.post("/api/market-edge/refresh", requireAuth, async (_req, res) => {
    try {
      await runMarketEdgeScan();
      res.json(getEdgeStatus());
    } catch (err) {
      console.error("[market-edge] refresh failed:", err);
      res.status(502).json({ error: "Scan failed", detail: (err as Error).message });
    }
  });

  app.get("/api/market-edge/news", requireAuth, async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    if (!q) return res.status(400).json({ error: "q is required" });
    try {
      // Fetch extra so headlines about excluded companies can be dropped.
      const items = (await newsProvider.search(q, 15)).filter((n) => !findExclusion(n.title));
      res.json({ items: items.slice(0, 3) });
    } catch (err) {
      res.status(502).json({ error: "News search failed", detail: (err as Error).message });
    }
  });
}
