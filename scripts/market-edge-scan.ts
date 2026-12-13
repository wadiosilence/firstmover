/**
 * Standalone Market Edge scan: runs one scan, saves the snapshot to
 * Postgres and exits. Use it from a scheduler (cron, a hosted scheduled job)
 * when the web app isn't running.
 *
 *   DATABASE_URL=... npm run edge:scan
 */

import { runMarketEdgeScan } from "../server/marketEdge/service";

runMarketEdgeScan()
  .then((r) => {
    const byGroup = r.rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.group] = (acc[row.group] ?? 0) + 1;
      return acc;
    }, {});
    console.log(JSON.stringify({ runId: r.runId, durationMs: r.durationMs, byGroup, errors: r.errors.length }));
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
