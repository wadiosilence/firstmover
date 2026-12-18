/**
 * @file shared/models/kalshiPicks.ts
 * @description Drizzle table for the Pick Scorecard: one row per daily Kalshi
 * pick (unique by date + ticker + lean), copied from the "Picks" sheet tab and
 * graded against Kalshi's public market results. Money is in dollars.
 */

import { pgTable, varchar, text, doublePrecision, timestamp, index } from "drizzle-orm/pg-core";

export const kalshiPicks = pgTable(
  "kalshi_picks",
  {
    /** `${pickDate}|${ticker}|${lean}` */
    id: varchar("id", { length: 200 }).primaryKey(),
    pickDate: varchar("pick_date", { length: 10 }).notNull(),
    ticker: varchar("ticker", { length: 128 }).notNull(),
    market: text("market").notNull(),
    group: varchar("group", { length: 16 }).notNull(),
    lean: varchar("lean", { length: 4 }).notNull(),
    price: doublePrecision("price"),
    limitPrice: doublePrecision("limit_price"),
    estChance: doublePrecision("est_chance"),
    why: text("why"),
    status: varchar("status", { length: 8 }).notNull().default("open"),
    result: varchar("result", { length: 8 }),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    closeTime: timestamp("close_time", { withTimezone: true }),
    pnlAtLimit: doublePrecision("pnl_at_limit"),
    gradedAt: timestamp("graded_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_kpk_ticker").on(t.ticker), index("idx_kpk_date").on(t.pickDate)],
);
export type KalshiPickRow = typeof kalshiPicks.$inferSelect;
export type InsertKalshiPick = typeof kalshiPicks.$inferInsert;
