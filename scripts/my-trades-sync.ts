/**
 * @file scripts/my-trades-sync.ts
 * @description Runs the My Trades sync once from the shell and prints counts
 * only (no account data). Usage:
 *   npm run trades:sync                 # everything
 *   npm run trades:sync -- fills        # just fills
 *   npm run trades:sync -- --full       # ignore the incremental start point
 */

import { syncMyTrades, type SyncPart } from "../server/services/kalshiSync";

const args = process.argv.slice(2);
const parts = args.filter((a) => !a.startsWith("--")) as SyncPart[];
const result = await syncMyTrades({ trigger: "script", parts: parts.length ? parts : undefined, full: args.includes("--full") });
console.log(JSON.stringify({ status: result.status, counts: result.counts, error: result.error }, null, 2));
process.exit(result.status === "ok" ? 0 : 1);
