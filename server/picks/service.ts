/**
 * @file server/picks/service.ts
 * @description Pick Scorecard sync: copies the daily picks from the "Picks"
 * sheet tab into Postgres, grades every unsettled pick against Kalshi's public
 * market data (read-only, no auth), matches picks to Wade's own fills from My
 * Trades, and writes the grades back to the sheet.
 *
 * Logs counts and errors only.
 */

import { inArray, sql } from "drizzle-orm";
import { db } from "../db";
import { kalshiPicks, type InsertKalshiPick, type KalshiPickRow } from "@shared/models/kalshiPicks";
import { kalshiFills, kalshiSettlements } from "@shared/models/kalshiTrades";
import { computeSettledPnl, type FillLite } from "@shared/myTrades";
import {
  buildScorecard,
  gradeCells,
  gradePick,
  matchTrade,
  parsePickRow,
  pickId,
  type MarketOutcome,
  type PickGroup,
  type PickInput,
  type PickLean,
  type ScoredPick,
  type ScorecardResponse,
} from "@shared/picks";
import { kalshiPublic, type KalshiMarketV2 } from "../marketEdge/kalshiPublic";
import { picksSheetConfigured, readPicksTab, writeGrades } from "./sheet";

export interface PicksSyncResult {
  status: "ok" | "error";
  counts: { rows: number; picks: number; skipped: number; graded: number; newlySettled: number; open: number };
  error: string | null;
}

let lastRun: { at: Date; result: PicksSyncResult } | null = null;
let running: Promise<PicksSyncResult> | null = null;

export function getLastPicksSync() {
  return lastRun;
}

/** Looks up markets by ticker, falling back to Kalshi's public /historical data. */
async function fetchOutcomes(tickers: string[]): Promise<Map<string, MarketOutcome>> {
  const out = new Map<string, MarketOutcome>();
  if (tickers.length === 0) return out;
  const live = await kalshiPublic.getMarketsByTickers(tickers);
  for (const m of live) out.set(m.ticker, m);
  for (const t of tickers.filter((t) => !out.has(t))) {
    const m: KalshiMarketV2 | null = await kalshiPublic.getHistoricalMarket(t);
    if (m) out.set(t, m);
  }
  return out;
}

const toInput = (r: KalshiPickRow): PickInput => ({
  pickDate: r.pickDate, ticker: r.ticker, market: r.market, group: r.group as PickGroup, lean: r.lean as PickLean,
  price: r.price, limit: r.limitPrice, estChance: r.estChance, why: r.why,
});

/** Picks from Postgres, graded fields as stored, with your trades matched in. */
async function loadScoredPicks(): Promise<ScoredPick[]> {
  const rows = await db.select().from(kalshiPicks);
  if (rows.length === 0) return [];
  const tickers = Array.from(new Set(rows.map((r) => r.ticker)));
  const fillRows = await db.select().from(kalshiFills).where(inArray(kalshiFills.ticker, tickers));
  const settleRows = await db.select().from(kalshiSettlements).where(inArray(kalshiSettlements.ticker, tickers));
  const fills: FillLite[] = fillRows.map((f) => ({
    ticker: f.ticker, side: f.side as "yes" | "no", count: f.count, price: f.price, fee: f.fee, createdTime: f.createdTime.toISOString(),
  }));
  const settledPnl = new Map(
    settleRows.map((s) => [
      s.ticker,
      computeSettledPnl(
        {
          ticker: s.ticker, eventTicker: s.eventTicker, marketResult: s.marketResult, side: s.side as "yes" | "no",
          count: s.count, yesCount: s.yesCount, yesTotalCost: s.yesTotalCost, noCount: s.noCount, noTotalCost: s.noTotalCost,
          revenue: s.revenue, fee: s.fee, settledTime: s.settledTime.toISOString(),
        },
        fills,
      ).pnl,
    ]),
  );
  // Next pick date for the same market and lean, so a fill counts for one pick only.
  const nextPick = new Map<string, string>();
  for (const r of rows) {
    const later = rows
      .filter((o) => o.ticker === r.ticker && o.lean === r.lean && o.pickDate > r.pickDate)
      .map((o) => o.pickDate)
      .sort()[0];
    if (later) nextPick.set(r.id, later);
  }
  return rows.map((r) => {
    const input = toInput(r);
    return {
      ...input,
      id: r.id,
      status: r.status as ScoredPick["status"],
      result: (r.result as ScoredPick["result"]) ?? null,
      settledAt: r.settledAt ? r.settledAt.toISOString() : null,
      closeTime: r.closeTime ? r.closeTime.toISOString() : null,
      pnlAtLimit: r.pnlAtLimit,
      trade: matchTrade(input, fills, settledPnl, nextPick.get(r.id)),
    };
  });
}

/**
 * One sync. `rows` replaces reading the sheet (used to import a CSV);
 * `writeBack` controls writing grades to the sheet (default: when read from it).
 */
export function syncPicks(opts: { rows?: unknown[][]; writeBack?: boolean } = {}): Promise<PicksSyncResult> {
  if (running) return running;
  running = runSync(opts).finally(() => {
    running = null;
  });
  return running;
}

async function runSync(opts: { rows?: unknown[][]; writeBack?: boolean }): Promise<PicksSyncResult> {
  const counts = { rows: 0, picks: 0, skipped: 0, graded: 0, newlySettled: 0, open: 0 };
  try {
    const fromSheet = !opts.rows && picksSheetConfigured();
    const rows = opts.rows ?? (fromSheet ? await readPicksTab() : []);
    counts.rows = rows.length;

    // 1. Parse and upsert the picks (input columns only; grades are ours).
    const parsed = rows.map((r) => parsePickRow(r));
    const byId = new Map<string, PickInput>();
    for (const p of parsed) {
      if (p.ok) byId.set(pickId(p.pick), p.pick);
      else if (p.reason !== "blank") counts.skipped++;
    }
    const inserts: InsertKalshiPick[] = Array.from(byId.entries()).map(([id, p]) => ({
      id, pickDate: p.pickDate, ticker: p.ticker, market: p.market, group: p.group, lean: p.lean,
      price: p.price, limitPrice: p.limit, estChance: p.estChance, why: p.why, updatedAt: new Date(),
    }));
    for (let i = 0; i < inserts.length; i += 500) {
      await db
        .insert(kalshiPicks)
        .values(inserts.slice(i, i + 500))
        .onConflictDoUpdate({
          target: kalshiPicks.id,
          set: {
            market: sql`excluded.market`, group: sql`excluded.group`, price: sql`excluded.price`,
            limitPrice: sql`excluded.limit_price`, estChance: sql`excluded.est_chance`, why: sql`excluded.why`,
            updatedAt: sql`excluded.updated_at`,
          },
        });
    }

    // 2. Grade every pick that hasn't settled yet (input changes re-grade too).
    const all = await db.select().from(kalshiPicks);
    counts.picks = all.length;
    const toGrade = all.filter((r) => r.status === "open" || r.gradedAt == null || r.updatedAt > r.gradedAt);
    const outcomes = await fetchOutcomes(Array.from(new Set(toGrade.map((r) => r.ticker))));
    const now = new Date();
    for (const r of toGrade) {
      const g = gradePick({ lean: r.lean as PickLean, price: r.price, limit: r.limitPrice }, outcomes.get(r.ticker) ?? null);
      if (r.status === "open" && g.status !== "open") counts.newlySettled++;
      await db
        .update(kalshiPicks)
        .set({
          status: g.status, result: g.result, pnlAtLimit: g.pnlAtLimit,
          settledAt: g.settledAt ? new Date(g.settledAt) : null,
          closeTime: g.closeTime ? new Date(g.closeTime) : null,
          gradedAt: now,
        })
        .where(sql`${kalshiPicks.id} = ${r.id}`);
      counts.graded++;
    }

    // 3. Write grades back to the sheet, row for row.
    const scored = await loadScoredPicks();
    counts.open = scored.filter((p) => p.status === "open").length;
    if (opts.writeBack ?? fromSheet) {
      const byScoredId = new Map(scored.map((p) => [p.id, p]));
      const stamp = now.toISOString().slice(0, 16).replace("T", " ") + " UTC";
      const blank = ["", "", "", "", "", "", "", ""];
      const cells = parsed.map((p) => {
        if (!p.ok) return p.reason === "blank" ? blank : [`Check row: ${p.reason}`, "", "", "", "", "", "", stamp];
        const s = byScoredId.get(pickId(p.pick));
        return s ? gradeCells(s, stamp) : blank;
      });
      await writeGrades(cells);
    }

    const result: PicksSyncResult = { status: "ok", counts, error: null };
    lastRun = { at: new Date(), result };
    console.log(`[picks] sync ok ${JSON.stringify(counts)}`);
    return result;
  } catch (err) {
    const result: PicksSyncResult = { status: "error", counts, error: (err as Error).message };
    lastRun = { at: new Date(), result };
    console.error("[picks] sync failed:", (err as Error).message);
    return result;
  }
}

export async function buildPicksScorecard(): Promise<ScorecardResponse> {
  const picks = await loadScoredPicks();
  const lastGraded = picks.length
    ? (await db.select({ at: sql<Date | null>`max(${kalshiPicks.gradedAt})` }).from(kalshiPicks))[0]?.at
    : null;
  return buildScorecard(picks, {
    lastRunAt: lastRun?.at.toISOString() ?? (lastGraded ? new Date(lastGraded).toISOString() : null),
    lastError: lastRun?.result.error ?? null,
    sheetConfigured: picksSheetConfigured(),
    skippedRows: lastRun?.result.counts.skipped ?? 0,
  });
}
