/**
 * @file server/jobs/marketEdgeJob.ts
 * @description Refreshes Market Edge every 30 minutes (same setInterval
 * pattern as the other jobs). For running without the web server, use
 * `npm run edge:scan` (scripts/market-edge-scan.ts).
 */

import { runMarketEdgeScan, setNextRunAt } from "../marketEdge/service";

export const MARKET_EDGE_INTERVAL_MS = 30 * 60 * 1000;

let intervalId: NodeJS.Timeout | null = null;

function tick() {
  setNextRunAt(new Date(Date.now() + MARKET_EDGE_INTERVAL_MS));
  runMarketEdgeScan().catch((err) => console.error("[market-edge] scan failed:", err));
}

export function startMarketEdgeJob(): void {
  if (intervalId) return;
  console.log("[market-edge] starting job (every 30 minutes)");
  tick();
  intervalId = setInterval(tick, MARKET_EDGE_INTERVAL_MS);
}

export function stopMarketEdgeJob(): void {
  if (intervalId) clearInterval(intervalId);
  intervalId = null;
  setNextRunAt(null);
}
