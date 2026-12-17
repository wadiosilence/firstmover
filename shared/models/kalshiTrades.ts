/**
 * @file shared/models/kalshiTrades.ts
 * @description Drizzle tables for My Trades (Wade's own Kalshi account,
 * synced read-only from /portfolio).
 *
 * - kalshi_fills: one row per fill, unique by Kalshi's fill_id.
 * - kalshi_settlements: one row per settled market, unique by ticker.
 * - kalshi_positions: open-position snapshot, one row per market per sync run.
 * - kalshi_sync_runs: one row per sync run (counts and errors only).
 *
 * Money is stored in dollars.
 */

import { pgTable, serial, varchar, text, doublePrecision, integer, boolean, timestamp, index, jsonb } from "drizzle-orm/pg-core";

export const kalshiFills = pgTable(
  "kalshi_fills",
  {
    fillId: varchar("fill_id", { length: 64 }).primaryKey(),
    orderId: varchar("order_id", { length: 64 }),
    ticker: varchar("ticker", { length: 128 }).notNull(),
    /** Outcome the fill gives exposure to (yes/no). Kalshi's outcome_side. */
    side: varchar("side", { length: 8 }).notNull(),
    /** buy/sell when Kalshi still sends it (deprecated field), else null. */
    action: varchar("action", { length: 8 }),
    count: doublePrecision("count").notNull(),
    /** Price per contract of `side`, in dollars. */
    price: doublePrecision("price").notNull(),
    yesPrice: doublePrecision("yes_price"),
    noPrice: doublePrecision("no_price"),
    fee: doublePrecision("fee").notNull().default(0),
    isTaker: boolean("is_taker"),
    createdTime: timestamp("created_time", { withTimezone: true }).notNull(),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
    exportedToSheetAt: timestamp("exported_to_sheet_at", { withTimezone: true }),
  },
  (t) => [index("idx_kf_ticker").on(t.ticker), index("idx_kf_created").on(t.createdTime)],
);
export type KalshiFillRow = typeof kalshiFills.$inferSelect;
export type InsertKalshiFill = typeof kalshiFills.$inferInsert;

export const kalshiSettlements = pgTable(
  "kalshi_settlements",
  {
    ticker: varchar("ticker", { length: 128 }).primaryKey(),
    eventTicker: varchar("event_ticker", { length: 128 }),
    marketResult: varchar("market_result", { length: 16 }).notNull(),
    /** Side held at settlement (the larger of yes/no count). */
    side: varchar("side", { length: 8 }).notNull(),
    count: doublePrecision("count").notNull(),
    yesCount: doublePrecision("yes_count").notNull().default(0),
    yesTotalCost: doublePrecision("yes_total_cost").notNull().default(0),
    noCount: doublePrecision("no_count").notNull().default(0),
    noTotalCost: doublePrecision("no_total_cost").notNull().default(0),
    /** Payout received at settlement, in dollars (Kalshi sends cents). */
    revenue: doublePrecision("revenue").notNull(),
    fee: doublePrecision("fee").notNull().default(0),
    /** Payout of one YES contract, in dollars. */
    yesValue: doublePrecision("yes_value"),
    settledTime: timestamp("settled_time", { withTimezone: true }).notNull(),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
    exportedToSheetAt: timestamp("exported_to_sheet_at", { withTimezone: true }),
  },
  (t) => [index("idx_ks_settled").on(t.settledTime)],
);
export type KalshiSettlementRow = typeof kalshiSettlements.$inferSelect;
export type InsertKalshiSettlement = typeof kalshiSettlements.$inferInsert;

export const kalshiPositions = pgTable(
  "kalshi_positions",
  {
    id: serial("id").primaryKey(),
    runId: varchar("run_id", { length: 64 }).notNull(),
    snapshotAt: timestamp("snapshot_at", { withTimezone: true }).notNull(),
    ticker: varchar("ticker", { length: 128 }).notNull(),
    /** Contracts held: positive = YES, negative = NO. */
    position: doublePrecision("position").notNull(),
    marketExposure: doublePrecision("market_exposure"),
    realizedPnl: doublePrecision("realized_pnl"),
    feesPaid: doublePrecision("fees_paid"),
    totalTraded: doublePrecision("total_traded"),
    lastUpdated: timestamp("last_updated", { withTimezone: true }),
  },
  (t) => [index("idx_kp_run").on(t.runId), index("idx_kp_ticker").on(t.ticker)],
);
export type KalshiPositionRow = typeof kalshiPositions.$inferSelect;
export type InsertKalshiPosition = typeof kalshiPositions.$inferInsert;

export const kalshiSyncRuns = pgTable("kalshi_sync_runs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  trigger: varchar("trigger", { length: 16 }).notNull(), // schedule | manual | script
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  status: varchar("status", { length: 16 }).notNull(), // running | ok | error
  /** Counts only, e.g. { fillsFetched, fillsNew, settlementsNew, positions }. */
  counts: jsonb("counts").$type<Record<string, number>>().notNull().default({}),
  balance: doublePrecision("balance"),
  portfolioValue: doublePrecision("portfolio_value"),
  error: text("error"),
});
export type KalshiSyncRun = typeof kalshiSyncRuns.$inferSelect;
