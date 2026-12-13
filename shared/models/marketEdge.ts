/**
 * @file shared/models/marketEdge.ts
 * @description Drizzle tables for the Market Edge scanner.
 *
 * - market_edge_snapshots: one row per market per scan run, so results can be
 *   checked later against how the market settled.
 * - kalshi_settled_markets: cache of settled Kalshi markets (historical data,
 *   used as the Phase 1 base-rate source for mention markets).
 * - kalshi_series_history_fetches: when each series' settled history was last pulled.
 */

import { pgTable, serial, varchar, text, real, integer, timestamp, jsonb, index } from "drizzle-orm/pg-core";

export const marketEdgeSnapshots = pgTable(
  "market_edge_snapshots",
  {
    id: serial("id").primaryKey(),
    runId: varchar("run_id", { length: 64 }).notNull(),
    runAt: timestamp("run_at", { withTimezone: true }).notNull(),
    marketTicker: varchar("market_ticker", { length: 128 }).notNull(),
    eventTicker: varchar("event_ticker", { length: 128 }).notNull(),
    seriesTicker: varchar("series_ticker", { length: 128 }).notNull(),
    group: varchar("group", { length: 16 }).notNull(),
    title: text("title").notNull(),
    word: text("word"),
    baseRate: real("base_rate"),
    pastEvents: integer("past_events"),
    yesBid: real("yes_bid"),
    yesAsk: real("yes_ask"),
    noBid: real("no_bid"),
    noAsk: real("no_ask"),
    lastPrice: real("last_price"),
    priceChange24h: real("price_change_24h"),
    volume24h: real("volume_24h"),
    edge: real("edge"),
    lean: varchar("lean", { length: 8 }),
    flags: jsonb("flags").$type<string[]>().notNull().default([]),
    closeTime: timestamp("close_time", { withTimezone: true }),
  },
  (t) => [
    index("idx_mes_market").on(t.marketTicker),
    index("idx_mes_run").on(t.runId),
  ],
);

export type MarketEdgeSnapshot = typeof marketEdgeSnapshots.$inferSelect;
export type InsertMarketEdgeSnapshot = typeof marketEdgeSnapshots.$inferInsert;

export const kalshiSettledMarkets = pgTable(
  "kalshi_settled_markets",
  {
    ticker: varchar("ticker", { length: 128 }).primaryKey(),
    seriesTicker: varchar("series_ticker", { length: 128 }).notNull(),
    eventTicker: varchar("event_ticker", { length: 128 }).notNull(),
    word: text("word").notNull(),
    result: varchar("result", { length: 16 }).notNull(),
    closeTime: timestamp("close_time", { withTimezone: true }),
    title: text("title"),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("idx_ksm_series").on(t.seriesTicker)],
);

export type KalshiSettledMarket = typeof kalshiSettledMarkets.$inferSelect;

export const kalshiSeriesHistoryFetches = pgTable("kalshi_series_history_fetches", {
  seriesTicker: varchar("series_ticker", { length: 128 }).primaryKey(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
});
