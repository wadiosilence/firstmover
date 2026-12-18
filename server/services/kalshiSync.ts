/**
 * @file server/services/kalshiSync.ts
 * @description My Trades sync: pulls Wade's own Kalshi fills, settlements,
 * open positions and balance (read-only GETs under /portfolio) and upserts
 * them into Postgres by Kalshi's ids, so re-runs never duplicate rows.
 *
 * Logs counts and errors only, never response bodies or account values.
 */

import crypto from "crypto";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "../db";
import {
  kalshiFills,
  kalshiPositions,
  kalshiSettlements,
  kalshiSyncRuns,
  type InsertKalshiFill,
  type InsertKalshiPosition,
  type InsertKalshiSettlement,
} from "@shared/models/kalshiTrades";
import {
  KalshiPortfolioClient,
  hasKalshiCredentials,
  type KalshiFillV2,
  type KalshiMarketPositionV2,
  type KalshiSettlementV2,
} from "./kalshiPortfolioClient";
import { exportNewRowsToSheet, sheetsExportEnabled } from "../myTrades/sheetsExport";

const num = (v: string | number | undefined | null): number | null => {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : null;
};

// ---------- Mapping (pure, tested) ----------

export function mapFill(f: KalshiFillV2): InsertKalshiFill | null {
  const fillId = f.fill_id ?? f.trade_id;
  const ticker = f.ticker ?? f.market_ticker;
  const side = (f.outcome_side ?? (f.book_side ? (f.book_side === "bid" ? "yes" : "no") : undefined) ??
    // Legacy: buy-yes/sell-no => yes exposure; buy-no/sell-yes => no exposure.
    (f.side && f.action ? ((f.side === "yes") === (f.action === "buy") ? "yes" : "no") : undefined)) as "yes" | "no" | undefined;
  const count = num(f.count_fp) ?? num(f.count);
  const yesPrice = num(f.yes_price_dollars);
  const noPrice = num(f.no_price_dollars);
  const created = f.created_time ?? (f.ts ? new Date(f.ts * 1000).toISOString() : undefined);
  if (!fillId || !ticker || !side || count == null || !created) return null;
  const price = side === "yes" ? yesPrice ?? (noPrice != null ? 1 - noPrice : null) : noPrice ?? (yesPrice != null ? 1 - yesPrice : null);
  if (price == null) return null;
  return {
    fillId,
    orderId: f.order_id ?? null,
    ticker,
    side,
    action: f.action ?? null,
    count,
    price,
    yesPrice,
    noPrice,
    fee: num(f.fee_cost) ?? 0,
    isTaker: f.is_taker ?? null,
    createdTime: new Date(created),
  };
}

export function mapSettlement(s: KalshiSettlementV2): InsertKalshiSettlement | null {
  if (!s.ticker || !s.settled_time) return null;
  const yesCount = num(s.yes_count_fp) ?? 0;
  const noCount = num(s.no_count_fp) ?? 0;
  const side = yesCount >= noCount ? "yes" : "no";
  return {
    ticker: s.ticker,
    eventTicker: s.event_ticker ?? null,
    marketResult: s.market_result ?? "unknown",
    side,
    count: Math.max(yesCount, noCount),
    yesCount,
    yesTotalCost: num(s.yes_total_cost_dollars) ?? 0,
    noCount,
    noTotalCost: num(s.no_total_cost_dollars) ?? 0,
    revenue: (num(s.revenue) ?? 0) / 100,
    fee: num(s.fee_cost) ?? 0,
    yesValue: s.value != null ? s.value / 100 : null,
    settledTime: new Date(s.settled_time),
  };
}

export function mapPosition(p: KalshiMarketPositionV2, runId: string, at: Date): InsertKalshiPosition | null {
  const position = num(p.position_fp);
  if (!p.ticker || position == null || position === 0) return null;
  return {
    runId,
    snapshotAt: at,
    ticker: p.ticker,
    position,
    marketExposure: num(p.market_exposure_dollars),
    realizedPnl: num(p.realized_pnl_dollars),
    feesPaid: num(p.fees_paid_dollars),
    totalTraded: num(p.total_traded_dollars),
    lastUpdated: p.last_updated_ts ? new Date(p.last_updated_ts) : null,
  };
}

// ---------- Sync ----------

export type SyncTrigger = "schedule" | "manual" | "script";
export type SyncPart = "fills" | "settlements" | "positions" | "balance";
const ALL_PARTS: SyncPart[] = ["fills", "settlements", "positions", "balance"];

export interface SyncResult {
  runId: string;
  status: "ok" | "error";
  counts: Record<string, number>;
  error: string | null;
}

/** Re-read a few days before the newest stored row; upserts make this safe. */
const OVERLAP_SECONDS = 3 * 24 * 3600;
const CHUNK = 500;

let running: Promise<SyncResult> | null = null;

export function isSyncRunning(): boolean {
  return running !== null;
}

export function syncMyTrades(opts: { trigger?: SyncTrigger; parts?: SyncPart[]; full?: boolean } = {}): Promise<SyncResult> {
  if (running) return running;
  running = doSync(opts).finally(() => {
    running = null;
  });
  return running;
}

async function doSync({ trigger = "manual", parts = ALL_PARTS, full = false }: { trigger?: SyncTrigger; parts?: SyncPart[]; full?: boolean }): Promise<SyncResult> {
  const runId = crypto.randomUUID();
  const startedAt = new Date();
  const counts: Record<string, number> = {};
  await db.insert(kalshiSyncRuns).values({ id: runId, trigger, startedAt, status: "running", counts });

  let balance: number | null = null;
  let portfolioValue: number | null = null;
  try {
    if (!hasKalshiCredentials()) throw new Error("KALSHI_API_KEY_ID / KALSHI_PRIVATE_KEY are not set");
    const client = new KalshiPortfolioClient();

    if (parts.includes("fills")) {
      const minTs = full ? undefined : toMinTs((await db.select({ t: sql<string | null>`max(${kalshiFills.createdTime})` }).from(kalshiFills))[0]?.t);
      const raw = await client.getFills({ minTs });
      const rows = raw.map(mapFill).filter((r): r is InsertKalshiFill => r !== null);
      counts.fillsFetched = raw.length;
      counts.fillsSkipped = raw.length - rows.length;
      counts.fillsNew = await upsertFills(rows);
    }

    if (parts.includes("settlements")) {
      const minTs = full ? undefined : toMinTs((await db.select({ t: sql<string | null>`max(${kalshiSettlements.settledTime})` }).from(kalshiSettlements))[0]?.t);
      const raw = await client.getSettlements({ minTs });
      const rows = raw.map(mapSettlement).filter((r): r is InsertKalshiSettlement => r !== null);
      counts.settlementsFetched = raw.length;
      counts.settlementsNew = await upsertSettlements(rows);
    }

    if (parts.includes("positions")) {
      const raw = await client.getOpenPositions();
      const rows = raw.map((p) => mapPosition(p, runId, startedAt)).filter((r): r is InsertKalshiPosition => r !== null);
      for (let i = 0; i < rows.length; i += CHUNK) await db.insert(kalshiPositions).values(rows.slice(i, i + CHUNK));
      counts.openPositions = rows.length;
    }

    if (parts.includes("balance")) {
      const b = await client.getBalance();
      balance = b.balance_dollars != null ? num(b.balance_dollars) : b.balance != null ? b.balance / 100 : null;
      portfolioValue = b.portfolio_value != null ? b.portfolio_value / 100 : null;
    }

    if (sheetsExportEnabled()) {
      const exported = await exportNewRowsToSheet();
      counts.sheetFillsAppended = exported.fills;
      counts.sheetSettlementsAppended = exported.settlements;
    }

    await db
      .update(kalshiSyncRuns)
      .set({ status: "ok", finishedAt: new Date(), counts, balance, portfolioValue })
      .where(eq(kalshiSyncRuns.id, runId));
    console.log(`[my-trades] sync ok (${trigger}): ${formatCounts(counts)}`);
    return { runId, status: "ok", counts, error: null };
  } catch (err) {
    const message = safeMessage(err);
    await db
      .update(kalshiSyncRuns)
      .set({ status: "error", finishedAt: new Date(), counts, error: message })
      .where(eq(kalshiSyncRuns.id, runId))
      .catch(() => {});
    console.error(`[my-trades] sync failed (${trigger}): ${message}; ${formatCounts(counts)}`);
    return { runId, status: "error", counts, error: message };
  }
}

function formatCounts(c: Record<string, number>): string {
  return Object.entries(c).map(([k, v]) => `${k}=${v}`).join(" ") || "no counts";
}

/** Error text without anything that could be account data. */
function safeMessage(err: unknown): string {
  const m = err instanceof Error ? err.message : String(err);
  return m.slice(0, 300);
}

/** Unix seconds a few days before the newest stored row, or undefined for a full pull. */
export function toMinTs(newest: string | Date | null | undefined): number | undefined {
  if (!newest) return undefined;
  const ms = new Date(newest).getTime();
  return Number.isFinite(ms) ? Math.floor(ms / 1000) - OVERLAP_SECONDS : undefined;
}

/** Inserts new fills, refreshes existing ones; returns how many were new. */
async function upsertFills(rows: InsertKalshiFill[]): Promise<number> {
  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const res = await db
      .insert(kalshiFills)
      .values(rows.slice(i, i + CHUNK))
      .onConflictDoUpdate({
        target: kalshiFills.fillId,
        set: {
          side: sql`excluded.side`,
          action: sql`excluded.action`,
          count: sql`excluded.count`,
          price: sql`excluded.price`,
          yesPrice: sql`excluded.yes_price`,
          noPrice: sql`excluded.no_price`,
          fee: sql`excluded.fee`,
          isTaker: sql`excluded.is_taker`,
          syncedAt: sql`now()`,
        },
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });
    inserted += res.filter((r) => r.inserted).length;
  }
  return inserted;
}

async function upsertSettlements(rows: InsertKalshiSettlement[]): Promise<number> {
  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const res = await db
      .insert(kalshiSettlements)
      .values(rows.slice(i, i + CHUNK))
      .onConflictDoUpdate({
        target: kalshiSettlements.ticker,
        set: {
          eventTicker: sql`excluded.event_ticker`,
          marketResult: sql`excluded.market_result`,
          side: sql`excluded.side`,
          count: sql`excluded.count`,
          yesCount: sql`excluded.yes_count`,
          yesTotalCost: sql`excluded.yes_total_cost`,
          noCount: sql`excluded.no_count`,
          noTotalCost: sql`excluded.no_total_cost`,
          revenue: sql`excluded.revenue`,
          fee: sql`excluded.fee`,
          yesValue: sql`excluded.yes_value`,
          settledTime: sql`excluded.settled_time`,
          syncedAt: sql`now()`,
        },
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });
    inserted += res.filter((r) => r.inserted).length;
  }
  return inserted;
}

export async function getLastSyncRun() {
  const [row] = await db.select().from(kalshiSyncRuns).orderBy(desc(kalshiSyncRuns.startedAt)).limit(1);
  return row ?? null;
}

export async function getLastOkSyncRun() {
  const [row] = await db
    .select()
    .from(kalshiSyncRuns)
    .where(eq(kalshiSyncRuns.status, "ok"))
    .orderBy(desc(kalshiSyncRuns.startedAt))
    .limit(1);
  return row ?? null;
}

