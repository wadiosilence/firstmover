/**
 * @file shared/schema.ts
 * @description Core database schema definitions for the MarketPulse platform.
 * 
 * This module defines all Drizzle ORM table schemas and TypeScript types
 * for the prediction market tracking application. It includes:
 * 
 * - Markets: Prediction market questions (Polymarket, Kalshi)
 * - TrackedUsers: New accounts being monitored on prediction platforms
 * - Bets: Individual trades/positions taken by tracked users
 * - Positions: Open positions for tracked users
 * - Alerts: User-defined alert rules with compound conditions
 * - AlertConditions: Individual conditions for alerts
 * - AlertNotifications: Triggered alert instances
 * - WalletClusters: Groups of linked wallets detected by behavioral analysis
 * 
 * This file is shared between frontend and backend via path alias @shared/.
 * All types are exported for use in both API responses and client state.
 */

import { pgTable, text, varchar, integer, real, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { sql } from "drizzle-orm";

/**
 * Platform type - supported prediction market platforms.
 */
export type Platform = "polymarket" | "kalshi";

// ============================================
// MARKETS SCHEMA
// ============================================

/**
 * Markets table - prediction market questions.
 * Stores market metadata, pricing, and volume data.
 */
export const markets = pgTable("markets", {
  id: varchar("id").primaryKey(),
  platform: text("platform").notNull().$type<Platform>(),
  title: text("title").notNull(),
  description: text("description"),
  category: text("category"),
  yesPrice: real("yes_price").notNull(),
  noPrice: real("no_price"),
  volume: real("volume").default(0),
  liquidity: real("liquidity").default(0),
  status: text("status").default("open"),
  endDate: text("end_date"),
  imageUrl: text("image_url"),
  slug: text("slug"),
  isResolved: boolean("is_resolved").default(false),
  resolvedAt: timestamp("resolved_at"),
});

export const insertMarketSchema = createInsertSchema(markets).omit({ id: true });
export type InsertMarket = z.infer<typeof insertMarketSchema>;
export type Market = typeof markets.$inferSelect;

// ============================================
// MARKET OUTCOMES SCHEMA
// ============================================

/**
 * MarketOutcomes table - stores resolution data for markets.
 * Records the winning outcome when a market is resolved.
 */
export const marketOutcomes = pgTable("market_outcomes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  marketId: varchar("market_id").notNull(),
  platform: text("platform").notNull().$type<Platform>(),
  resolvedAt: timestamp("resolved_at").notNull(),
  winningOutcome: text("winning_outcome").notNull(),
  resolutionSource: text("resolution_source"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertMarketOutcomeSchema = createInsertSchema(marketOutcomes).omit({ id: true, createdAt: true });
export type InsertMarketOutcome = z.infer<typeof insertMarketOutcomeSchema>;
export type MarketOutcome = typeof marketOutcomes.$inferSelect;

// ============================================
// TRACKED USERS SCHEMA
// ============================================

/**
 * TrackedUsers table - prediction market users being monitored.
 * Tracks account age, betting activity, and clustering information.
 */
export const trackedUsers = pgTable("tracked_users", {
  id: varchar("id").primaryKey(),
  platform: text("platform").notNull().$type<Platform>(),
  address: text("address").notNull(),
  username: text("username"),
  accountCreatedAt: text("account_created_at"),
  accountAgeDays: integer("account_age_days"),
  accountAgeHours: integer("account_age_hours"), // For fresh account filtering (0-48h)
  totalBets: integer("total_bets").default(0),
  totalVolume: real("total_volume").default(0),
  openPositions: integer("open_positions").default(0), // Replaced win rate with open positions
  isFollowed: boolean("is_followed").default(false),
  // First bet tracking
  firstBetId: text("first_bet_id"),
  firstBetTimestamp: text("first_bet_timestamp"),
  firstBetAmount: real("first_bet_amount"),
  // Wallet clustering
  clusterId: text("cluster_id"),
});

export const insertTrackedUserSchema = createInsertSchema(trackedUsers).omit({ id: true });
export type InsertTrackedUser = z.infer<typeof insertTrackedUserSchema>;
export type TrackedUser = typeof trackedUsers.$inferSelect;

// ============================================
// BETS SCHEMA
// ============================================

/**
 * Bets table - individual trades/positions.
 * Captures bet details, market context, and account age at time of bet.
 */
export const bets = pgTable("bets", {
  id: varchar("id").primaryKey(),
  platform: text("platform").notNull().$type<Platform>(),
  userId: text("user_id").notNull(),
  userAddress: text("user_address"),
  username: text("username"),
  marketId: text("market_id").notNull(),
  marketTitle: text("market_title").notNull(),
  marketSlug: text("market_slug"),
  side: text("side").notNull(), // "YES" or "NO"
  price: real("price").notNull(),
  amount: real("amount").notNull(),
  timestamp: text("timestamp").notNull(),
  accountAgeDays: integer("account_age_days"),
  accountAgeHours: integer("account_age_hours"), // For fresh account filtering
  isFirstBet: boolean("is_first_bet").default(false), // First bet tracking
  clusterId: text("cluster_id"), // Wallet cluster membership
});

export const insertBetSchema = createInsertSchema(bets).omit({ id: true });
export type InsertBet = z.infer<typeof insertBetSchema>;
export type Bet = typeof bets.$inferSelect;

// ============================================
// POSITIONS SCHEMA
// ============================================

/**
 * Positions table - open positions for tracked users.
 * Tracks current holdings and P&L calculations.
 */
export const positions = pgTable("positions", {
  id: varchar("id").primaryKey(),
  platform: text("platform").notNull().$type<Platform>(),
  userId: text("user_id").notNull(),
  marketId: text("market_id").notNull(),
  marketTitle: text("market_title").notNull(),
  side: text("side").notNull(),
  size: real("size").notNull(),
  avgPrice: real("avg_price"),
  currentPrice: real("current_price"),
  pnl: real("pnl"),
});

export const insertPositionSchema = createInsertSchema(positions).omit({ id: true });
export type InsertPosition = z.infer<typeof insertPositionSchema>;
export type Position = typeof positions.$inferSelect;

// ============================================
// ALERT SYSTEM SCHEMAS
// ============================================

/**
 * Alert condition types - what properties can be filtered on.
 */
export type AlertConditionType = "platform" | "category" | "accountAgeHours" | "betAmount" | "marketId" | "userId";

/**
 * Alert comparators - how to compare values.
 */
export type AlertComparator = "equals" | "notEquals" | "lessThan" | "lessThanOrEqual" | "greaterThan" | "greaterThanOrEqual";

/**
 * Alerts table - user-defined alert rules.
 * Each alert can have multiple conditions (AND logic).
 */
export const alerts = pgTable("alerts", {
  id: varchar("id").primaryKey(),
  userId: text("user_id").notNull(), // App user who created the alert
  name: text("name").notNull(),
  description: text("description"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertAlertSchema = createInsertSchema(alerts).omit({ id: true, createdAt: true });
export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type Alert = typeof alerts.$inferSelect;

/**
 * AlertConditions table - individual conditions for alerts.
 * Normalized table allowing compound alert rules.
 */
export const alertConditions = pgTable("alert_conditions", {
  id: varchar("id").primaryKey(),
  alertId: text("alert_id").notNull(),
  conditionType: text("condition_type").notNull().$type<AlertConditionType>(),
  comparator: text("comparator").notNull().$type<AlertComparator>(),
  value: text("value").notNull(), // JSON stringified for arrays/complex values
});

export const insertAlertConditionSchema = createInsertSchema(alertConditions).omit({ id: true });
export type InsertAlertCondition = z.infer<typeof insertAlertConditionSchema>;
export type AlertCondition = typeof alertConditions.$inferSelect;

/**
 * AlertNotifications table - triggered alert instances.
 * Links alerts to the bets that triggered them.
 */
export const alertNotifications = pgTable("alert_notifications", {
  id: varchar("id").primaryKey(),
  alertId: text("alert_id").notNull(),
  betId: text("bet_id").notNull(),
  triggeredAt: timestamp("triggered_at").defaultNow(),
  isRead: boolean("is_read").default(false),
});

export const insertAlertNotificationSchema = createInsertSchema(alertNotifications).omit({ id: true, triggeredAt: true });
export type InsertAlertNotification = z.infer<typeof insertAlertNotificationSchema>;
export type AlertNotification = typeof alertNotifications.$inferSelect;

// ============================================
// WALLET CLUSTERING SCHEMA
// ============================================

/**
 * WalletClusters table - groups of linked wallets.
 * Detected via behavioral patterns (shared markets, timing, amounts).
 */
export const walletClusters = pgTable("wallet_clusters", {
  id: varchar("id").primaryKey(),
  name: text("name"),
  memberCount: integer("member_count").default(0),
  totalVolume: real("total_volume").default(0),
  confidenceScore: real("confidence_score").default(0), // 0-1 score indicating cluster strength
  detectedAt: timestamp("detected_at").defaultNow(),
  // Reasons for clustering
  sharedMarkets: boolean("shared_markets").default(false),
  similarTiming: boolean("similar_timing").default(false),
  similarAmounts: boolean("similar_amounts").default(false),
});

export const insertWalletClusterSchema = createInsertSchema(walletClusters).omit({ id: true, detectedAt: true });
export type InsertWalletCluster = z.infer<typeof insertWalletClusterSchema>;
export type WalletCluster = typeof walletClusters.$inferSelect;

// ============================================
// COMPOSITE TYPES FOR API RESPONSES
// ============================================

/**
 * WalletCluster with its member users for display.
 */
export interface WalletClusterWithMembers extends WalletCluster {
  members: TrackedUser[];
}

/**
 * Alert with its conditions for display/editing.
 */
export interface AlertWithConditions extends Alert {
  conditions: AlertCondition[];
}

/**
 * AlertNotification with full details for display.
 */
export interface AlertNotificationWithDetails extends AlertNotification {
  alert: Alert;
  bet: Bet;
}

// ============================================
// NON-PERSISTED TYPES
// ============================================

/**
 * Dashboard statistics - computed, not stored.
 */
export interface DashboardStats {
  totalTrackedUsers: number;
  totalBetsToday: number;
  totalVolumeToday: number;
  avgAccountAge: number;
  topBetAmount: number;
  activePlatforms: Platform[];
}

/**
 * Filter options for bet queries.
 */
export interface FilterOptions {
  platform: Platform | "all";
  accountAgeMin: number;
  accountAgeMax: number;
  accountAgeHoursMax?: number; // For fresh accounts filter (0-48h)
  minBetSize: number;
  sortBy: "timestamp" | "amount" | "accountAge";
  sortOrder: "asc" | "desc";
  isFirstBet?: boolean; // Filter for first bets only
}

// ============================================
// API SYNC STATE
// ============================================

/**
 * API sync state table - tracks last sync timestamps and cursors for each platform.
 * Used by background jobs to perform incremental data fetching.
 */
export const apiSyncState = pgTable("api_sync_state", {
  id: varchar("id").primaryKey(),
  platform: text("platform").notNull().$type<Platform>(),
  syncType: text("sync_type").notNull(), // "markets", "activity", "trades"
  lastSyncAt: timestamp("last_sync_at"),
  lastCursor: text("last_cursor"),
  lastTimestamp: timestamp("last_timestamp"),
  status: text("status").default("idle"), // "idle", "syncing", "error"
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertApiSyncStateSchema = createInsertSchema(apiSyncState).omit({ id: true });
export type InsertApiSyncState = z.infer<typeof insertApiSyncStateSchema>;
export type ApiSyncState = typeof apiSyncState.$inferSelect;

// Re-export auth models
export * from "./models/auth";
export * from "./models/marketEdge";
export * from "./models/kalshiTrades";
export * from "./models/kalshiPicks";
