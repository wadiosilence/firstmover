/**
 * @file server/myTrades/view.ts
 * @description Builds the My Trades page data from Postgres: open positions
 * (latest snapshot) with avg cost and current price, settled markets joined
 * to their fills for avg cost and P&L, and running totals.
 *
 * Current prices and titles come from Kalshi's public, unauthenticated market
 * data (GET /markets?tickers=...), cached for a few minutes.
 */

import { desc, eq } from "drizzle-orm";
import { db } from "../db";
import { kalshiFills, kalshiPositions, kalshiSettlements } from "@shared/models/kalshiTrades";
import {
  computeSettledPnl,
  computeTotals,
  type FillLite,
  type MyTradesResponse,
  type OpenPositionView,
} from "@shared/myTrades";
import { dollars, kalshiPublic, type KalshiMarketV2 } from "../marketEdge/kalshiPublic";
import { getLastOkSyncRun, getLastSyncRun, isSyncRunning } from "../services/kalshiSync";
import { hasKalshiCredentials } from "../services/kalshiPortfolioClient";
import { getNextScheduledSync } from "./schedule";
import { sheetsExportEnabled } from "./sheetsExport";

const PRICE_TTL_MS = 5 * 60 * 1000;
const marketCache = new Map<string, { at: number; m: KalshiMarketV2 | null }>();

async function getMarkets(tickers: string[], ttlMs: number): Promise<Map<string, KalshiMarketV2 | null>> {
  const now = Date.now();
  const stale = tickers.filter((t) => {
    const c = marketCache.get(t);
    return !c || now - c.at > ttlMs;
  });
  if (stale.length) {
    try {
      const fetched = await kalshiPublic.getMarketsByTickers(stale);
      const byTicker = new Map(fetched.map((m) => [m.ticker, m]));
      for (const t of stale) marketCache.set(t, { at: now, m: byTicker.get(t) ?? marketCache.get(t)?.m ?? null });
    } catch (err) {
      console.error("[my-trades] market price lookup failed:", (err as Error).message);
    }
  }
  return new Map(tickers.map((t) => [t, marketCache.get(t)?.m ?? null]));
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

export async function buildMyTrades(): Promise<MyTradesResponse> {
  const [lastRun, lastOk] = await Promise.all([getLastSyncRun(), getLastOkSyncRun()]);

  const fillRows = await db.select().from(kalshiFills);
  const fills: FillLite[] = fillRows.map((f) => ({
    ticker: f.ticker, side: f.side as "yes" | "no", count: f.count, price: f.price, fee: f.fee, createdTime: f.createdTime.toISOString(),
  }));
  const oldestFill = fillRows.reduce<Date | null>((a, f) => (!a || f.createdTime < a ? f.createdTime : a), null);

  // Latest positions snapshot.
  const [latestSnap] = await db.select({ runId: kalshiPositions.runId }).from(kalshiPositions).orderBy(desc(kalshiPositions.snapshotAt)).limit(1);
  const positions = latestSnap ? await db.select().from(kalshiPositions).where(eq(kalshiPositions.runId, latestSnap.runId)) : [];
  const settlementRows = await db.select().from(kalshiSettlements).orderBy(desc(kalshiSettlements.settledTime));

  const openTickers = positions.map((p) => p.ticker);
  const markets = await getMarkets(
    Array.from(new Set([...openTickers, ...settlementRows.map((s) => s.ticker)])),
    PRICE_TTL_MS,
  );

  const open: OpenPositionView[] = positions.map((p) => {
    const side = p.position > 0 ? "yes" : "no";
    const count = Math.abs(p.position);
    const m = markets.get(p.ticker) ?? null;
    const avgCost = p.marketExposure != null && count > 0 ? p.marketExposure / count : null;
    const bid = m ? dollars(side === "yes" ? m.yes_bid_dollars : m.no_bid_dollars) : null;
    const last = m ? dollars(m.last_price_dollars) : null;
    const lastForSide = last == null ? null : side === "yes" ? last : 1 - last;
    const marketValue = bid != null ? bid * count : null;
    return {
      ticker: p.ticker,
      title: m ? marketTitle(m) : null,
      side,
      count,
      avgCost,
      currentPrice: bid,
      lastPrice: lastForSide,
      costBasis: p.marketExposure,
      marketValue,
      unrealizedPnl: marketValue != null && p.marketExposure != null ? marketValue - p.marketExposure : null,
      closeTime: m?.close_time ?? null,
    };
  });
  open.sort((a, b) => (b.costBasis ?? 0) - (a.costBasis ?? 0));

  const settled = settlementRows.map((s) => {
    const m = markets.get(s.ticker) ?? null;
    return computeSettledPnl(
      {
        ticker: s.ticker, eventTicker: s.eventTicker, marketResult: s.marketResult, side: s.side as "yes" | "no",
        count: s.count, yesCount: s.yesCount, yesTotalCost: s.yesTotalCost, noCount: s.noCount, noTotalCost: s.noTotalCost,
        revenue: s.revenue, fee: s.fee, settledTime: s.settledTime.toISOString(),
      },
      fills,
      m ? marketTitle(m) : null,
    );
  });

  const next = getNextScheduledSync();
  return {
    sync: {
      configured: hasKalshiCredentials(),
      running: isSyncRunning(),
      lastRun: lastRun
        ? {
            id: lastRun.id, trigger: lastRun.trigger, startedAt: lastRun.startedAt.toISOString(), finishedAt: iso(lastRun.finishedAt),
            status: lastRun.status, counts: lastRun.counts, error: lastRun.error,
          }
        : null,
      nextRunAt: iso(next),
      sheetsExport: sheetsExportEnabled(),
    },
    balance: lastOk?.balance ?? null,
    portfolioValue: lastOk?.portfolioValue ?? null,
    totals: computeTotals(settled, open),
    open,
    settled,
    fillCount: fillRows.length,
    oldestFill: iso(oldestFill),
  };
}

function marketTitle(m: KalshiMarketV2): string {
  const sub = m.yes_sub_title && !m.title.includes(m.yes_sub_title) ? ` — ${m.yes_sub_title}` : "";
  return `${m.title}${sub}`;
}
