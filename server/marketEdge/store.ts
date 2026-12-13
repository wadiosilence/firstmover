/**
 * @file server/marketEdge/store.ts
 * @description Postgres (Drizzle) storage for Market Edge: the settled-market
 * cache used for base rates, and the per-run snapshots.
 */

import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db";
import {
  kalshiSeriesHistoryFetches,
  kalshiSettledMarkets,
  marketEdgeSnapshots,
  type InsertMarketEdgeSnapshot,
} from "@shared/models/marketEdge";
import type { EdgeRow, EdgeScanResult } from "@shared/marketEdge";
import type { SettledMarketStore, SettledRow } from "./providers/history";

export class PgSettledStore implements SettledMarketStore {
  async getSettled(seriesTicker: string): Promise<SettledRow[]> {
    const rows = await db.select().from(kalshiSettledMarkets).where(eq(kalshiSettledMarkets.seriesTicker, seriesTicker));
    return rows.map((r) => ({
      ticker: r.ticker,
      seriesTicker: r.seriesTicker,
      eventTicker: r.eventTicker,
      word: r.word,
      result: r.result === "yes" ? "yes" : "no",
      closeTime: r.closeTime ? r.closeTime.toISOString() : null,
      title: r.title,
    }));
  }

  async lastFetchedAt(seriesTicker: string): Promise<Date | null> {
    const [row] = await db
      .select()
      .from(kalshiSeriesHistoryFetches)
      .where(eq(kalshiSeriesHistoryFetches.seriesTicker, seriesTicker));
    return row?.fetchedAt ?? null;
  }

  async saveSettled(seriesTicker: string, rows: SettledRow[]): Promise<void> {
    const now = new Date();
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500).map((r) => ({
        ticker: r.ticker,
        seriesTicker: r.seriesTicker,
        eventTicker: r.eventTicker,
        word: r.word,
        result: r.result,
        closeTime: r.closeTime ? new Date(r.closeTime) : null,
        title: r.title,
        fetchedAt: now,
      }));
      await db
        .insert(kalshiSettledMarkets)
        .values(chunk)
        .onConflictDoNothing({ target: kalshiSettledMarkets.ticker });
    }
    await db
      .insert(kalshiSeriesHistoryFetches)
      .values({ seriesTicker, fetchedAt: now })
      .onConflictDoUpdate({ target: kalshiSeriesHistoryFetches.seriesTicker, set: { fetchedAt: now } });
  }
}

function snapshotRow(result: EdgeScanResult, r: EdgeRow): InsertMarketEdgeSnapshot {
  return {
    runId: result.runId,
    runAt: new Date(result.startedAt),
    marketTicker: r.marketTicker,
    eventTicker: r.eventTicker,
    seriesTicker: r.seriesTicker,
    group: r.group,
    title: `${r.eventTitle} — ${r.label}`,
    word: r.group === "mentions" ? r.label : null,
    baseRate: r.baseRate,
    pastEvents: r.group === "mentions" ? r.pastEvents.length : null,
    yesBid: r.yesBid,
    yesAsk: r.yesAsk,
    noBid: r.noBid,
    noAsk: r.noAsk,
    lastPrice: r.lastPrice,
    priceChange24h: r.priceChange24h,
    volume24h: r.volume24h,
    edge: r.edge,
    lean: r.lean,
    flags: r.flags,
    closeTime: r.closeTime ? new Date(r.closeTime) : null,
  };
}

/** Saves one row per market for this run. */
export async function saveSnapshot(result: EdgeScanResult): Promise<number> {
  const rows = result.rows.map((r) => snapshotRow(result, r));
  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(marketEdgeSnapshots).values(rows.slice(i, i + 500));
  }
  return rows.length;
}

/** Latest snapshot rows for a set of markets (for later checks against settlements). */
export async function getSnapshotsForMarkets(tickers: string[]) {
  if (tickers.length === 0) return [];
  return db.select().from(marketEdgeSnapshots).where(and(inArray(marketEdgeSnapshots.marketTicker, tickers)));
}
