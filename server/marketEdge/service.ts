/**
 * @file server/marketEdge/service.ts
 * @description Holds the latest Market Edge result and runs scans (one at a
 * time). Used by the API routes, the 30-minute job and the standalone script.
 */

import type { EdgeScanResult, EdgeScanStatus } from "@shared/marketEdge";
import { kalshiPublic } from "./kalshiPublic";
import { KalshiSettlementHistoryProvider, type MentionHistoryProvider } from "./providers/history";
import { runEdgeScan } from "./scanner";
import { PgSettledStore, saveSnapshot } from "./store";

const log = (msg: string) => console.log(`[market-edge] ${msg}`);

// Transcript providers (FMP earnings calls, Fed press conferences) go first in
// this list once they exist; Kalshi's own settlement history is the fallback.
const historyProviders: MentionHistoryProvider[] = [
  new KalshiSettlementHistoryProvider(kalshiPublic, new PgSettledStore()),
];

let lastResult: EdgeScanResult | null = null;
let running: Promise<EdgeScanResult> | null = null;
let nextRunAt: Date | null = null;

export function setNextRunAt(d: Date | null) {
  nextRunAt = d;
}

export function getEdgeStatus(): EdgeScanStatus {
  return { running: running !== null, lastResult, nextRunAt: nextRunAt?.toISOString() ?? null };
}

/** Runs a scan, or joins the one already running. Saves a snapshot. */
export function runMarketEdgeScan(): Promise<EdgeScanResult> {
  if (running) return running;
  running = (async () => {
    log("scan started");
    const result = await runEdgeScan({ kalshi: kalshiPublic, historyProviders, log });
    lastResult = result;
    try {
      const n = await saveSnapshot(result);
      log(`snapshot saved: ${n} rows (run ${result.runId})`);
    } catch (err) {
      result.errors.push(`snapshot: ${(err as Error).message.slice(0, 200)}`);
      log(`snapshot failed: ${(err as Error).message}`);
    }
    log(`scan finished in ${Math.round(result.durationMs / 1000)}s: ${result.rows.length} markets, ${result.errors.length} errors`);
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}
