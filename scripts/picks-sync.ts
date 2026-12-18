/**
 * @file scripts/picks-sync.ts
 * @description Runs the Pick Scorecard sync once and prints counts. Usage:
 *   npm run picks:sync                       # read the Picks tab, grade, write back
 *   npm run picks:sync -- --csv picks.csv    # import picks from a CSV (same columns A-I)
 *   npm run picks:sync -- --print            # also print the scorecard summary
 */

import fs from "fs";
import { buildPicksScorecard, syncPicks } from "../server/picks/service";

/** Minimal CSV parser (quoted fields, commas, newlines in quotes). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const args = process.argv.slice(2);
const csvAt = args.indexOf("--csv");
let rows: unknown[][] | undefined;
if (csvAt >= 0) {
  const all = parseCsv(fs.readFileSync(args[csvAt + 1], "utf8"));
  rows = /date/i.test(String(all[0]?.[0] ?? "")) ? all.slice(1) : all;
}
const result = await syncPicks({ rows, writeBack: rows ? false : undefined });
console.log(JSON.stringify(result, null, 2));
if (args.includes("--print")) {
  const card = await buildPicksScorecard();
  console.log(JSON.stringify({ summary: card.summary, byGroup: card.byGroup, calibration: card.calibration, traded: card.traded }, null, 2));
}
process.exit(result.status === "ok" ? 0 : 1);
