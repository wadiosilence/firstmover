/**
 * @file server/storage.ts
 * @description Data access layer for the MarketPulse platform.
 * 
 * This module provides a storage interface (IStorage) and an in-memory
 * implementation (MemStorage) for all data operations. The storage
 * abstraction allows for easy migration to a database-backed implementation.
 * 
 * The storage handles:
 * - User management (app users, subscription, roles)
 * - Market data (Polymarket, Kalshi markets)
 * - Bet tracking (individual trades, filters)
 * - Tracked users (prediction market accounts being monitored)
 * - Alert system (alerts, conditions, notifications)
 * - Wallet clustering (linked account detection)
 * - Admin operations (metrics, audit logs, user management)
 * 
 * The MemStorage class seeds demo data on initialization for development.
 * 
 * @exports IStorage - Storage interface for data operations
 * @exports MemStorage - In-memory implementation with demo data
 * @exports storage - Singleton storage instance
 */

import type { 
  User, UpsertUser, 
  Market, InsertMarket,
  Bet, InsertBet,
  TrackedUser, InsertTrackedUser,
  Position, InsertPosition,
  DashboardStats,
  Platform,
  FilterOptions,
  Alert, InsertAlert,
  AlertCondition, InsertAlertCondition,
  AlertNotification, InsertAlertNotification,
  AlertWithConditions,
  AlertNotificationWithDetails,
  AlertConditionType,
  AlertComparator,
  WalletCluster, InsertWalletCluster,
  WalletClusterWithMembers,
  MarketOutcome, InsertMarketOutcome
} from "@shared/schema";
import type { AuditLog, InsertAuditLog, UserRole} from "@shared/models/auth";
import { users as usersTable, auditLogs as auditLogsTable } from "@shared/models/auth";
import { db } from "./db";
import { eq, desc, like, or, count, sql } from "drizzle-orm";
import { randomUUID } from "crypto";

/**
 * Admin dashboard metrics interface.
 * Aggregated statistics for the admin panel.
 */
export interface AdminMetrics {
  totalUsers: number;
  proUsers: number;
  freeUsers: number;
  giftedUsers: number;
  totalBets: number;
  totalVolume: number;
  recentSignups: number;
  activeAlerts: number;
}

export interface UserListResult {
  users: User[];
  total: number;
  page: number;
  limit: number;
}

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByStripeCustomerId(stripeCustomerId: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  getMarkets(filters?: { platform?: Platform | "all"; category?: string; sortBy?: string; limit?: number }): Promise<Market[]>;
  getMarket(id: string): Promise<Market | undefined>;
  upsertMarket(market: InsertMarket & { id: string }): Promise<Market>;
  
  getBets(filters?: FilterOptions & { limit?: number }): Promise<Bet[]>;
  getBet(id: string): Promise<Bet | undefined>;
  createBet(bet: InsertBet & { id: string }): Promise<Bet>;
  
  getTrackedUsers(filters?: { platform?: Platform | "all" }): Promise<TrackedUser[]>;
  getTrackedUser(id: string): Promise<TrackedUser | undefined>;
  upsertTrackedUser(user: InsertTrackedUser & { id: string }): Promise<TrackedUser>;
  followUser(userId: string): Promise<TrackedUser | undefined>;
  unfollowUser(userId: string): Promise<TrackedUser | undefined>;
  
  getStats(): Promise<DashboardStats>;
  
  // Alert methods
  getAlerts(userId: string): Promise<AlertWithConditions[]>;
  getAlert(id: string): Promise<AlertWithConditions | undefined>;
  createAlert(alert: InsertAlert & { id: string }, conditions: (InsertAlertCondition & { id: string })[]): Promise<AlertWithConditions>;
  updateAlert(id: string, updates: Partial<InsertAlert>): Promise<Alert | undefined>;
  deleteAlert(id: string): Promise<boolean>;
  toggleAlert(id: string): Promise<Alert | undefined>;
  getActiveAlertsForPlatform(platform: Platform): Promise<AlertWithConditions[]>;
  
  // Alert notification methods
  getAlertNotifications(userId: string, filters?: { alertId?: string; isRead?: boolean }): Promise<AlertNotificationWithDetails[]>;
  createAlertNotification(notification: InsertAlertNotification & { id: string }): Promise<AlertNotification>;
  markNotificationRead(id: string): Promise<AlertNotification | undefined>;
  getUnreadNotificationCount(userId: string): Promise<number>;
  
  // Wallet cluster methods
  getWalletClusters(): Promise<WalletClusterWithMembers[]>;
  getWalletCluster(id: string): Promise<WalletClusterWithMembers | undefined>;
  upsertWalletCluster(cluster: InsertWalletCluster & { id: string }): Promise<WalletCluster>;
  
  // Market outcome methods
  getMarketOutcome(marketId: string): Promise<MarketOutcome | undefined>;
  getMarketOutcomes(filters?: { platform?: Platform; limit?: number }): Promise<MarketOutcome[]>;
  createMarketOutcome(outcome: InsertMarketOutcome): Promise<MarketOutcome>;
  resolveMarket(marketId: string, outcome: { winningOutcome: string; resolvedAt: Date; resolutionSource?: string }): Promise<{ market: Market; outcome: MarketOutcome }>;
  getUnresolvedMarkets(platform?: Platform): Promise<Market[]>;
  
  // Admin methods
  getAllUsers(filters?: { search?: string; role?: string; tier?: string; page?: number; limit?: number }): Promise<UserListResult>;
  giftProToUser(userId: string, gift: { giftedBy: string; giftExpiresAt: Date | null; giftNotes?: string }): Promise<User>;
  revokeGiftFromUser(userId: string): Promise<User>;
  updateUserRole(userId: string, role: UserRole): Promise<User>;
  getAdminMetrics(): Promise<AdminMetrics>;
  createAuditLog(log: Omit<InsertAuditLog, 'id' | 'createdAt'>): Promise<AuditLog>;
  getAuditLogs(filters?: { page?: number; limit?: number; action?: string; adminId?: string }): Promise<{ logs: AuditLog[]; total: number }>;
  
  // User preferences
  updateUserPreferences(userId: string, preferences: { emailAlertsEnabled?: boolean; weeklyDigestEnabled?: boolean }): Promise<User>;
  
  // Market bet stats for admin
  getMarketBetStats(): Promise<Record<string, { marketId: string; betCount: number; freshAccountBets: number }>>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private markets: Map<string, Market>;
  private bets: Map<string, Bet>;
  private trackedUsers: Map<string, TrackedUser>;
  private positions: Map<string, Position>;
  private alerts: Map<string, Alert>;
  private alertConditions: Map<string, AlertCondition>;
  private alertNotifications: Map<string, AlertNotification>;
  private walletClusters: Map<string, WalletCluster>;
  private auditLogs: Map<string, AuditLog>;
  private marketOutcomes: Map<string, MarketOutcome>;

  constructor() {
    this.users = new Map();
    this.markets = new Map();
    this.bets = new Map();
    this.trackedUsers = new Map();
    this.positions = new Map();
    this.alerts = new Map();
    this.alertConditions = new Map();
    this.alertNotifications = new Map();
    this.walletClusters = new Map();
    this.auditLogs = new Map();
    this.marketOutcomes = new Map();
    
    const useDemoData = process.env.USE_DEMO_DATA === "true";
    if (useDemoData) {
      console.log("[storage] Loading demo data for development...");
      this.seedData();
    } else {
      console.log("[storage] Starting with empty storage (beta/production mode)");
    }
  }

  private seedData() {
    const now = new Date();
    
    const sampleMarkets: (InsertMarket & { id: string })[] = [
      {
        id: "pm-1",
        platform: "polymarket",
        title: "Will Bitcoin reach $150K by end of Q1 2026?",
        description: "This market resolves to YES if Bitcoin trades at or above $150,000 on any major exchange.",
        category: "Crypto",
        yesPrice: 0.42,
        noPrice: 0.58,
        volume: 2450000,
        liquidity: 850000,
        status: "open",
        endDate: "2026-03-31",
        slug: "bitcoin-150k-q1-2026",
      },
      {
        id: "pm-2",
        platform: "polymarket",
        title: "Will the Fed cut rates in January 2026?",
        description: "This market resolves based on the Federal Reserve's decision at their January meeting.",
        category: "Economics",
        yesPrice: 0.28,
        noPrice: 0.72,
        volume: 1890000,
        liquidity: 620000,
        status: "open",
        endDate: "2026-01-31",
        slug: "fed-rate-cut-january-2026",
      },
      {
        id: "pm-3",
        platform: "polymarket",
        title: "Will OpenAI release GPT-5 by March 2026?",
        description: "Market resolves to YES if OpenAI publicly releases GPT-5 or equivalent model.",
        category: "Tech",
        yesPrice: 0.65,
        noPrice: 0.35,
        volume: 3200000,
        liquidity: 1100000,
        status: "open",
        endDate: "2026-03-31",
        slug: "openai-gpt5-march-2026",
      },
      {
        id: "ks-1",
        platform: "kalshi",
        title: "Will inflation exceed 3% in January 2026?",
        category: "Economics",
        yesPrice: 0.35,
        noPrice: 0.65,
        volume: 980000,
        liquidity: 340000,
        status: "open",
        endDate: "2026-02-15",
      },
      {
        id: "ks-2",
        platform: "kalshi",
        title: "Will the S&P 500 close above 6000 this week?",
        category: "Finance",
        yesPrice: 0.72,
        noPrice: 0.28,
        volume: 1560000,
        liquidity: 520000,
        status: "open",
        endDate: "2026-01-10",
      },
      {
        id: "pm-4",
        platform: "polymarket",
        title: "Will there be a major AI regulation bill passed in 2026?",
        category: "Politics",
        yesPrice: 0.38,
        noPrice: 0.62,
        volume: 890000,
        liquidity: 290000,
        status: "open",
        endDate: "2026-12-31",
        slug: "ai-regulation-bill-2026",
      },
      {
        id: "ks-3",
        platform: "kalshi",
        title: "Will the Chiefs win Super Bowl LX?",
        category: "Sports",
        yesPrice: 0.22,
        noPrice: 0.78,
        volume: 4500000,
        liquidity: 1800000,
        status: "open",
        endDate: "2026-02-09",
      },
      {
        id: "pm-5",
        platform: "polymarket",
        title: "Will Apple release AR glasses in 2026?",
        category: "Tech",
        yesPrice: 0.45,
        noPrice: 0.55,
        volume: 1200000,
        liquidity: 420000,
        status: "open",
        endDate: "2026-12-31",
        slug: "apple-ar-glasses-2026",
      },
    ];

    for (const market of sampleMarkets) {
      this.markets.set(market.id, market as Market);
    }

    const sampleUsers: (InsertTrackedUser & { id: string })[] = [
      {
        id: "user-1",
        platform: "polymarket",
        address: "0x7a3b5E8c2F1d4A6b9C0e3D5f8A2b1c4D7e6F9a0B",
        username: "CryptoWhale23",
        accountCreatedAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 5,
        accountAgeHours: 120,
        totalBets: 12,
        totalVolume: 45000,
        openPositions: 3,
        isFollowed: true,
        firstBetId: "bet-first-1",
        firstBetTimestamp: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000).toISOString(),
        firstBetAmount: 2000,
        clusterId: "cluster-1",
      },
      {
        id: "user-2",
        platform: "polymarket",
        address: "0x1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c",
        username: "NewTrader2026",
        accountCreatedAt: new Date(now.getTime() - 12 * 24 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 12,
        accountAgeHours: 288,
        totalBets: 8,
        totalVolume: 22500,
        openPositions: 2,
        isFollowed: false,
        firstBetId: "bet-first-2",
        firstBetTimestamp: new Date(now.getTime() - 12 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000).toISOString(),
        firstBetAmount: 1500,
        clusterId: "cluster-1",
      },
      {
        id: "user-3",
        platform: "kalshi",
        address: "ks_user_abc123",
        username: "EconPredictor",
        accountCreatedAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 3,
        accountAgeHours: 72,
        totalBets: 25,
        totalVolume: 78000,
        openPositions: 5,
        isFollowed: true,
        firstBetId: "bet-3",
        firstBetTimestamp: new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString(),
        firstBetAmount: 8000,
      },
      {
        id: "user-4",
        platform: "polymarket",
        address: "0x9f8e7d6c5b4a3c2d1e0f9a8b7c6d5e4f3a2b1c0d",
        username: null,
        accountCreatedAt: new Date(now.getTime() - 21 * 24 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 21,
        accountAgeHours: 504,
        totalBets: 4,
        totalVolume: 15000,
        openPositions: 1,
        isFollowed: false,
        firstBetId: "bet-7",
        firstBetTimestamp: new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString(),
        firstBetAmount: 1800,
      },
      {
        id: "user-5",
        platform: "kalshi",
        address: "ks_user_xyz789",
        username: "SportsGuru",
        accountCreatedAt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 7,
        accountAgeHours: 168,
        totalBets: 18,
        totalVolume: 52000,
        openPositions: 4,
        isFollowed: true,
        firstBetId: "bet-5",
        firstBetTimestamp: new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString(),
        firstBetAmount: 12000,
      },
      {
        id: "user-6",
        platform: "polymarket",
        address: "0x2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b",
        username: "TechBets",
        accountCreatedAt: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 15,
        accountAgeHours: 360,
        totalBets: 9,
        totalVolume: 31000,
        openPositions: 2,
        isFollowed: false,
        firstBetId: "bet-6",
        firstBetTimestamp: new Date(now.getTime() - 8 * 60 * 60 * 1000).toISOString(),
        firstBetAmount: 4200,
      },
      {
        id: "user-7",
        platform: "polymarket",
        address: "0xfresh123456789abcdef0123456789abcdef01234",
        username: "FreshWhale",
        accountCreatedAt: new Date(now.getTime() - 18 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 0,
        accountAgeHours: 18,
        totalBets: 1,
        totalVolume: 15000,
        openPositions: 1,
        isFollowed: false,
        firstBetId: "bet-9",
        firstBetTimestamp: new Date(now.getTime() - 30 * 60 * 1000).toISOString(),
        firstBetAmount: 15000,
      },
      {
        id: "user-8",
        platform: "kalshi",
        address: "ks_user_fresh456",
        username: "NewbieTrader",
        accountCreatedAt: new Date(now.getTime() - 36 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 1,
        accountAgeHours: 36,
        totalBets: 1,
        totalVolume: 3200,
        openPositions: 1,
        isFollowed: false,
        firstBetId: "bet-10",
        firstBetTimestamp: new Date(now.getTime() - 1 * 60 * 60 * 1000).toISOString(),
        firstBetAmount: 3200,
      },
      {
        id: "user-9",
        platform: "polymarket",
        address: "0xlinked111222333444555666777888999aaabbb",
        username: "LinkedWallet1",
        accountCreatedAt: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 4,
        accountAgeHours: 96,
        totalBets: 6,
        totalVolume: 18000,
        openPositions: 2,
        isFollowed: false,
        clusterId: "cluster-2",
      },
      {
        id: "user-10",
        platform: "polymarket",
        address: "0xlinked999888777666555444333222111ccc",
        username: "LinkedWallet2",
        accountCreatedAt: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000 + 30 * 60 * 1000).toISOString(),
        accountAgeDays: 4,
        accountAgeHours: 95,
        totalBets: 6,
        totalVolume: 18500,
        openPositions: 2,
        isFollowed: false,
        clusterId: "cluster-2",
      },
    ];

    for (const user of sampleUsers) {
      this.trackedUsers.set(user.id, user as TrackedUser);
    }

    const sampleBets: (InsertBet & { id: string })[] = [
      {
        id: "bet-1",
        platform: "polymarket",
        userId: "user-1",
        userAddress: "0x7a3b5E8c2F1d4A6b9C0e3D5f8A2b1c4D7e6F9a0B",
        username: "CryptoWhale23",
        marketId: "pm-1",
        marketTitle: "Will Bitcoin reach $150K by end of Q1 2026?",
        marketSlug: "bitcoin-150k-q1-2026",
        side: "YES",
        price: 0.42,
        amount: 5000,
        timestamp: new Date(now.getTime() - 15 * 60 * 1000).toISOString(),
        accountAgeDays: 5,
        accountAgeHours: 120,
        isFirstBet: false,
        clusterId: "cluster-1",
      },
      {
        id: "bet-2",
        platform: "polymarket",
        userId: "user-2",
        userAddress: "0x1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c",
        username: "NewTrader2026",
        marketId: "pm-3",
        marketTitle: "Will OpenAI release GPT-5 by March 2026?",
        marketSlug: "openai-gpt5-march-2026",
        side: "YES",
        price: 0.65,
        amount: 2500,
        timestamp: new Date(now.getTime() - 45 * 60 * 1000).toISOString(),
        accountAgeDays: 12,
        accountAgeHours: 288,
      },
      {
        id: "bet-3",
        platform: "kalshi",
        userId: "user-3",
        userAddress: "ks_user_abc123",
        username: "EconPredictor",
        marketId: "ks-1",
        marketTitle: "Will inflation exceed 3% in January 2026?",
        side: "NO",
        price: 0.65,
        amount: 8000,
        timestamp: new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 3,
        accountAgeHours: 72,
      },
      {
        id: "bet-4",
        platform: "polymarket",
        userId: "user-1",
        userAddress: "0x7a3b5E8c2F1d4A6b9C0e3D5f8A2b1c4D7e6F9a0B",
        username: "CryptoWhale23",
        marketId: "pm-2",
        marketTitle: "Will the Fed cut rates in January 2026?",
        marketSlug: "fed-rate-cut-january-2026",
        side: "NO",
        price: 0.72,
        amount: 3500,
        timestamp: new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 5,
        accountAgeHours: 120,
      },
      {
        id: "bet-5",
        platform: "kalshi",
        userId: "user-5",
        userAddress: "ks_user_xyz789",
        username: "SportsGuru",
        marketId: "ks-3",
        marketTitle: "Will the Chiefs win Super Bowl LX?",
        side: "YES",
        price: 0.22,
        amount: 12000,
        timestamp: new Date(now.getTime() - 5 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 7,
        accountAgeHours: 168,
      },
      {
        id: "bet-6",
        platform: "polymarket",
        userId: "user-6",
        userAddress: "0x2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b",
        username: "TechBets",
        marketId: "pm-5",
        marketTitle: "Will Apple release AR glasses in 2026?",
        marketSlug: "apple-ar-glasses-2026",
        side: "YES",
        price: 0.45,
        amount: 4200,
        timestamp: new Date(now.getTime() - 8 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 15,
        accountAgeHours: 360,
      },
      {
        id: "bet-7",
        platform: "polymarket",
        userId: "user-4",
        userAddress: "0x9f8e7d6c5b4a3c2d1e0f9a8b7c6d5e4f3a2b1c0d",
        username: null,
        marketId: "pm-4",
        marketTitle: "Will there be a major AI regulation bill passed in 2026?",
        marketSlug: "ai-regulation-bill-2026",
        side: "NO",
        price: 0.62,
        amount: 1800,
        timestamp: new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 21,
        accountAgeHours: 504,
      },
      {
        id: "bet-8",
        platform: "kalshi",
        userId: "user-3",
        userAddress: "ks_user_abc123",
        username: "EconPredictor",
        marketId: "ks-2",
        marketTitle: "Will the S&P 500 close above 6000 this week?",
        side: "YES",
        price: 0.72,
        amount: 6500,
        timestamp: new Date(now.getTime() - 18 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 3,
        accountAgeHours: 72,
      },
      {
        id: "bet-9",
        platform: "polymarket",
        userId: "user-7",
        userAddress: "0xfresh123456789abcdef0123456789abcdef01234",
        username: "FreshWhale",
        marketId: "pm-1",
        marketTitle: "Will Bitcoin reach $150K by end of Q1 2026?",
        marketSlug: "bitcoin-150k-q1-2026",
        side: "YES",
        price: 0.43,
        amount: 15000,
        timestamp: new Date(now.getTime() - 30 * 60 * 1000).toISOString(),
        accountAgeDays: 0,
        accountAgeHours: 18,
        isFirstBet: true,
      },
      {
        id: "bet-10",
        platform: "kalshi",
        userId: "user-8",
        userAddress: "ks_user_fresh456",
        username: "NewbieTrader",
        marketId: "ks-3",
        marketTitle: "Will the Chiefs win Super Bowl LX?",
        side: "NO",
        price: 0.78,
        amount: 3200,
        timestamp: new Date(now.getTime() - 1 * 60 * 60 * 1000).toISOString(),
        accountAgeDays: 1,
        accountAgeHours: 36,
        isFirstBet: true,
      },
    ];

    for (const bet of sampleBets) {
      this.bets.set(bet.id, bet as Bet);
    }
    
    // Sample wallet clusters
    const sampleClusters: (InsertWalletCluster & { id: string })[] = [
      {
        id: "cluster-1",
        name: "Crypto Trading Group A",
        memberCount: 2,
        totalVolume: 67500,
        confidenceScore: 0.85,
        sharedMarkets: true,
        similarTiming: true,
        similarAmounts: false,
      },
      {
        id: "cluster-2",
        name: "Linked Wallets B",
        memberCount: 2,
        totalVolume: 36500,
        confidenceScore: 0.92,
        sharedMarkets: true,
        similarTiming: true,
        similarAmounts: true,
      },
    ];
    
    for (const cluster of sampleClusters) {
      this.walletClusters.set(cluster.id, {
        ...cluster,
        detectedAt: new Date()
      } as WalletCluster);
    }
  }

  async getUser(id: string): Promise<User | undefined> {
    // Query from PostgreSQL database
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    // Query from PostgreSQL database
    const [user] = await db.select().from(usersTable).where(eq(usersTable.email, email));
    return user;
  }

  async getUserByStripeCustomerId(stripeCustomerId: string): Promise<User | undefined> {
    // Query from PostgreSQL database
    const [user] = await db.select().from(usersTable).where(eq(usersTable.stripeCustomerId, stripeCustomerId));
    return user;
  }

  async upsertUser(upsertUser: UpsertUser): Promise<User> {
    const id = upsertUser.id || randomUUID();
    const existing = this.users.get(id);
    const user: User = { 
      id,
      email: upsertUser.email ?? existing?.email ?? null,
      firstName: upsertUser.firstName ?? existing?.firstName ?? null,
      lastName: upsertUser.lastName ?? existing?.lastName ?? null,
      profileImageUrl: upsertUser.profileImageUrl ?? existing?.profileImageUrl ?? null,
      role: upsertUser.role ?? existing?.role ?? "user",
      subscriptionTier: upsertUser.subscriptionTier ?? existing?.subscriptionTier ?? "free",
      subscriptionExpiresAt: upsertUser.subscriptionExpiresAt ?? existing?.subscriptionExpiresAt ?? null,
      subscriptionStatus: upsertUser.subscriptionStatus ?? existing?.subscriptionStatus ?? null,
      stripeCustomerId: upsertUser.stripeCustomerId ?? existing?.stripeCustomerId ?? null,
      stripeSubscriptionId: upsertUser.stripeSubscriptionId ?? existing?.stripeSubscriptionId ?? null,
      isGifted: upsertUser.isGifted ?? existing?.isGifted ?? false,
      giftedBy: upsertUser.giftedBy ?? existing?.giftedBy ?? null,
      giftedAt: upsertUser.giftedAt ?? existing?.giftedAt ?? null,
      giftExpiresAt: upsertUser.giftExpiresAt ?? existing?.giftExpiresAt ?? null,
      giftNotes: upsertUser.giftNotes ?? existing?.giftNotes ?? null,
      referralCode: upsertUser.referralCode ?? existing?.referralCode ?? null,
      referredBy: upsertUser.referredBy ?? existing?.referredBy ?? null,
      createdAt: existing?.createdAt ?? new Date(),
      updatedAt: new Date()
    };
    this.users.set(id, user);
    return user;
  }

  async getMarkets(filters?: { platform?: Platform | "all"; category?: string; sortBy?: string; limit?: number }): Promise<Market[]> {
    let markets = Array.from(this.markets.values());
    
    if (filters?.platform && filters.platform !== "all") {
      markets = markets.filter(m => m.platform === filters.platform);
    }
    
    if (filters?.category && filters.category !== "All") {
      markets = markets.filter(m => m.category?.toLowerCase() === filters.category?.toLowerCase());
    }
    
    if (filters?.sortBy === "volume") {
      markets.sort((a, b) => (b.volume || 0) - (a.volume || 0));
    } else if (filters?.sortBy === "price") {
      markets.sort((a, b) => b.yesPrice - a.yesPrice);
    }
    
    if (filters?.limit) {
      markets = markets.slice(0, filters.limit);
    }
    
    return markets;
  }

  async getMarket(id: string): Promise<Market | undefined> {
    return this.markets.get(id);
  }

  async upsertMarket(market: InsertMarket & { id: string }): Promise<Market> {
    this.markets.set(market.id, market as Market);
    return market as Market;
  }

  async getBets(filters?: FilterOptions & { limit?: number; isFirstBet?: boolean }): Promise<Bet[]> {
    let bets = Array.from(this.bets.values());
    
    if (filters?.platform && filters.platform !== "all") {
      bets = bets.filter(b => b.platform === filters.platform);
    }
    
    // Account age filters only apply to non-anonymous bets (Polymarket)
    // Anonymous Kalshi bets (userId: ks-anonymous) are always included
    if (filters?.accountAgeMin !== undefined || filters?.accountAgeMax !== undefined) {
      bets = bets.filter(b => {
        // Always include anonymous trades
        if (b.userId === "ks-anonymous") return true;
        
        const days = b.accountAgeDays || 0;
        if (filters?.accountAgeMin !== undefined && days < filters.accountAgeMin) return false;
        if (filters?.accountAgeMax !== undefined && days > filters.accountAgeMax) return false;
        return true;
      });
    }
    
    if (filters?.minBetSize !== undefined && filters.minBetSize > 0) {
      bets = bets.filter(b => b.amount >= filters.minBetSize);
    }
    
    // Fresh accounts filter (0-48h)
    if (filters?.accountAgeHoursMax !== undefined) {
      bets = bets.filter(b => {
        const hours = b.accountAgeHours ?? (b.accountAgeDays ? b.accountAgeDays * 24 : null);
        return hours !== null && hours <= filters.accountAgeHoursMax!;
      });
    }
    
    // First bets only filter
    if (filters?.isFirstBet === true) {
      bets = bets.filter(b => b.isFirstBet === true);
    }
    
    if (filters?.sortBy === "timestamp") {
      bets.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    } else if (filters?.sortBy === "amount") {
      bets.sort((a, b) => b.amount - a.amount);
    } else if (filters?.sortBy === "accountAge") {
      bets.sort((a, b) => (a.accountAgeDays || 0) - (b.accountAgeDays || 0));
    } else {
      bets.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }
    
    if (filters?.sortOrder === "asc") {
      bets.reverse();
    }
    
    if (filters?.limit) {
      bets = bets.slice(0, filters.limit);
    }
    
    return bets;
  }

  async getBet(id: string): Promise<Bet | undefined> {
    return this.bets.get(id);
  }

  async createBet(bet: InsertBet & { id: string }): Promise<Bet> {
    this.bets.set(bet.id, bet as Bet);
    return bet as Bet;
  }

  async getTrackedUsers(filters?: { platform?: Platform | "all" }): Promise<TrackedUser[]> {
    let users = Array.from(this.trackedUsers.values());
    
    if (filters?.platform && filters.platform !== "all") {
      users = users.filter(u => u.platform === filters.platform);
    }
    
    users.sort((a, b) => (a.accountAgeDays || 0) - (b.accountAgeDays || 0));
    
    return users;
  }

  async getTrackedUser(id: string): Promise<TrackedUser | undefined> {
    return this.trackedUsers.get(id);
  }

  async upsertTrackedUser(user: InsertTrackedUser & { id: string }): Promise<TrackedUser> {
    this.trackedUsers.set(user.id, user as TrackedUser);
    return user as TrackedUser;
  }

  async followUser(userId: string): Promise<TrackedUser | undefined> {
    const user = this.trackedUsers.get(userId);
    if (user) {
      user.isFollowed = true;
      this.trackedUsers.set(userId, user);
      return user;
    }
    return undefined;
  }

  async unfollowUser(userId: string): Promise<TrackedUser | undefined> {
    const user = this.trackedUsers.get(userId);
    if (user) {
      user.isFollowed = false;
      this.trackedUsers.set(userId, user);
      return user;
    }
    return undefined;
  }

  async getStats(): Promise<DashboardStats> {
    const users = Array.from(this.trackedUsers.values());
    const bets = Array.from(this.bets.values());
    
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    const betsToday = bets.filter(b => new Date(b.timestamp) >= todayStart);
    const volumeToday = betsToday.reduce((sum, b) => sum + b.amount, 0);
    const avgAge = users.length > 0
      ? users.reduce((sum, u) => sum + (u.accountAgeDays || 0), 0) / users.length
      : 0;
    const topBet = bets.length > 0
      ? Math.max(...bets.map(b => b.amount))
      : 0;
    
    const platforms = new Set(users.map(u => u.platform));
    
    return {
      totalTrackedUsers: users.length,
      totalBetsToday: betsToday.length,
      totalVolumeToday: volumeToday,
      avgAccountAge: Math.round(avgAge),
      topBetAmount: topBet,
      activePlatforms: Array.from(platforms) as Platform[],
    };
  }

  // Alert methods
  async getAlerts(userId: string): Promise<AlertWithConditions[]> {
    const userAlerts = Array.from(this.alerts.values()).filter(a => a.userId === userId);
    return userAlerts.map(alert => ({
      ...alert,
      conditions: Array.from(this.alertConditions.values()).filter(c => c.alertId === alert.id)
    }));
  }

  async getAlert(id: string): Promise<AlertWithConditions | undefined> {
    const alert = this.alerts.get(id);
    if (!alert) return undefined;
    return {
      ...alert,
      conditions: Array.from(this.alertConditions.values()).filter(c => c.alertId === id)
    };
  }

  async createAlert(alert: InsertAlert & { id: string }, conditions: (InsertAlertCondition & { id: string })[]): Promise<AlertWithConditions> {
    const newAlert: Alert = {
      id: alert.id,
      userId: alert.userId,
      name: alert.name,
      description: alert.description ?? null,
      isActive: alert.isActive ?? true,
      createdAt: new Date()
    };
    this.alerts.set(alert.id, newAlert);
    
    const savedConditions: AlertCondition[] = [];
    for (const condition of conditions) {
      const newCondition: AlertCondition = {
        id: condition.id,
        alertId: condition.alertId,
        conditionType: condition.conditionType as AlertConditionType,
        comparator: condition.comparator as AlertComparator,
        value: condition.value
      };
      this.alertConditions.set(condition.id, newCondition);
      savedConditions.push(newCondition);
    }
    
    return { ...newAlert, conditions: savedConditions };
  }

  async updateAlert(id: string, updates: Partial<InsertAlert>): Promise<Alert | undefined> {
    const alert = this.alerts.get(id);
    if (!alert) return undefined;
    const updated = { ...alert, ...updates };
    this.alerts.set(id, updated);
    return updated;
  }

  async deleteAlert(id: string): Promise<boolean> {
    const existed = this.alerts.has(id);
    this.alerts.delete(id);
    // Delete associated conditions
    for (const [condId, cond] of Array.from(this.alertConditions.entries())) {
      if (cond.alertId === id) {
        this.alertConditions.delete(condId);
      }
    }
    // Delete associated notifications
    for (const [notifId, notif] of Array.from(this.alertNotifications.entries())) {
      if (notif.alertId === id) {
        this.alertNotifications.delete(notifId);
      }
    }
    return existed;
  }

  async toggleAlert(id: string): Promise<Alert | undefined> {
    const alert = this.alerts.get(id);
    if (!alert) return undefined;
    alert.isActive = !alert.isActive;
    this.alerts.set(id, alert);
    return alert;
  }

  async getActiveAlertsForPlatform(platform: Platform): Promise<AlertWithConditions[]> {
    const activeAlerts = Array.from(this.alerts.values()).filter(a => a.isActive);
    const alertsWithConditions = activeAlerts.map(alert => ({
      ...alert,
      conditions: Array.from(this.alertConditions.values()).filter(c => c.alertId === alert.id)
    }));
    
    return alertsWithConditions.filter(alert => {
      const platformCondition = alert.conditions.find(c => c.conditionType === "platform");
      if (!platformCondition) return true;
      return platformCondition.value.toLowerCase() === platform.toLowerCase();
    });
  }

  // Alert notification methods
  async getAlertNotifications(userId: string, filters?: { alertId?: string; isRead?: boolean }): Promise<AlertNotificationWithDetails[]> {
    const userAlerts = Array.from(this.alerts.values()).filter(a => a.userId === userId);
    const alertIds = new Set(userAlerts.map(a => a.id));
    
    let notifications = Array.from(this.alertNotifications.values())
      .filter(n => alertIds.has(n.alertId));
    
    if (filters?.alertId) {
      notifications = notifications.filter(n => n.alertId === filters.alertId);
    }
    if (filters?.isRead !== undefined) {
      notifications = notifications.filter(n => n.isRead === filters.isRead);
    }
    
    notifications.sort((a, b) => {
      const aTime = a.triggeredAt ? new Date(a.triggeredAt).getTime() : 0;
      const bTime = b.triggeredAt ? new Date(b.triggeredAt).getTime() : 0;
      return bTime - aTime;
    });
    
    return notifications.map(n => {
      const alert = this.alerts.get(n.alertId)!;
      const bet = this.bets.get(n.betId)!;
      return { ...n, alert, bet };
    }).filter(n => n.alert && n.bet);
  }

  async createAlertNotification(notification: InsertAlertNotification & { id: string }): Promise<AlertNotification> {
    const newNotification: AlertNotification = {
      ...notification,
      isRead: notification.isRead ?? false,
      triggeredAt: new Date()
    };
    this.alertNotifications.set(notification.id, newNotification);
    return newNotification;
  }

  async markNotificationRead(id: string): Promise<AlertNotification | undefined> {
    const notification = this.alertNotifications.get(id);
    if (!notification) return undefined;
    notification.isRead = true;
    this.alertNotifications.set(id, notification);
    return notification;
  }

  async getUnreadNotificationCount(userId: string): Promise<number> {
    const userAlerts = Array.from(this.alerts.values()).filter(a => a.userId === userId);
    const alertIds = new Set(userAlerts.map(a => a.id));
    return Array.from(this.alertNotifications.values())
      .filter(n => alertIds.has(n.alertId) && !n.isRead)
      .length;
  }
  
  // Wallet cluster methods
  async getWalletClusters(): Promise<WalletClusterWithMembers[]> {
    const clusters = Array.from(this.walletClusters.values());
    return clusters.map(cluster => ({
      ...cluster,
      members: Array.from(this.trackedUsers.values()).filter(u => u.clusterId === cluster.id)
    }));
  }
  
  async getWalletCluster(id: string): Promise<WalletClusterWithMembers | undefined> {
    const cluster = this.walletClusters.get(id);
    if (!cluster) return undefined;
    return {
      ...cluster,
      members: Array.from(this.trackedUsers.values()).filter(u => u.clusterId === cluster.id)
    };
  }
  
  async upsertWalletCluster(cluster: InsertWalletCluster & { id: string }): Promise<WalletCluster> {
    const newCluster: WalletCluster = {
      id: cluster.id,
      name: cluster.name ?? null,
      memberCount: cluster.memberCount ?? 0,
      totalVolume: cluster.totalVolume ?? 0,
      confidenceScore: cluster.confidenceScore ?? 0,
      sharedMarkets: cluster.sharedMarkets ?? false,
      similarTiming: cluster.similarTiming ?? false,
      similarAmounts: cluster.similarAmounts ?? false,
      detectedAt: new Date()
    };
    this.walletClusters.set(cluster.id, newCluster);
    return newCluster;
  }
  
  // Admin methods - Query from PostgreSQL database
  async getAllUsers(filters?: { search?: string; role?: string; tier?: string; page?: number; limit?: number }): Promise<UserListResult> {
    const page = filters?.page || 1;
    const limit = filters?.limit || 20;
    const offset = (page - 1) * limit;
    
    // Get total count
    const [{ value: total }] = await db.select({ value: count() }).from(usersTable);
    
    // Get paginated users from database
    const users = await db.select().from(usersTable).orderBy(desc(usersTable.createdAt)).limit(limit).offset(offset);
    
    // Apply in-memory filters for simplicity (works well for small user bases)
    let filteredUsers = users;
    
    if (filters?.search) {
      const searchLower = filters.search.toLowerCase();
      filteredUsers = filteredUsers.filter(u => 
        u.email?.toLowerCase().includes(searchLower) ||
        u.firstName?.toLowerCase().includes(searchLower) ||
        u.lastName?.toLowerCase().includes(searchLower)
      );
    }
    
    if (filters?.role) {
      filteredUsers = filteredUsers.filter(u => u.role === filters.role);
    }
    
    if (filters?.tier) {
      filteredUsers = filteredUsers.filter(u => u.subscriptionTier === filters.tier);
    }
    
    return { users: filteredUsers, total: Number(total), page, limit };
  }
  
  async giftProToUser(userId: string, gift: { giftedBy: string; giftExpiresAt: Date | null; giftNotes?: string }): Promise<User> {
    const [updatedUser] = await db.update(usersTable)
      .set({
        subscriptionTier: "pro",
        isGifted: true,
        giftedBy: gift.giftedBy,
        giftedAt: new Date(),
        giftExpiresAt: gift.giftExpiresAt,
        giftNotes: gift.giftNotes || null,
        updatedAt: new Date()
      })
      .where(eq(usersTable.id, userId))
      .returning();
    
    if (!updatedUser) {
      throw new Error("User not found");
    }
    return updatedUser;
  }
  
  async revokeGiftFromUser(userId: string): Promise<User> {
    const [updatedUser] = await db.update(usersTable)
      .set({
        subscriptionTier: "free",
        isGifted: false,
        giftedBy: null,
        giftedAt: null,
        giftExpiresAt: null,
        giftNotes: null,
        updatedAt: new Date()
      })
      .where(eq(usersTable.id, userId))
      .returning();
    
    if (!updatedUser) {
      throw new Error("User not found");
    }
    return updatedUser;
  }
  
  async updateUserRole(userId: string, role: UserRole): Promise<User> {
    const [updatedUser] = await db.update(usersTable)
      .set({
        role,
        updatedAt: new Date()
      })
      .where(eq(usersTable.id, userId))
      .returning();
    
    if (!updatedUser) {
      throw new Error("User not found");
    }
    return updatedUser;
  }
  
  async getAdminMetrics(): Promise<AdminMetrics> {
    // Query users from database
    const allUsers = await db.select().from(usersTable);
    const bets = Array.from(this.bets.values());
    const alerts = Array.from(this.alerts.values());
    
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    return {
      totalUsers: allUsers.length,
      proUsers: allUsers.filter(u => u.subscriptionTier === "pro").length,
      freeUsers: allUsers.filter(u => u.subscriptionTier === "free" || !u.subscriptionTier).length,
      giftedUsers: allUsers.filter(u => u.isGifted).length,
      totalBets: bets.length,
      totalVolume: bets.reduce((sum, b) => sum + b.amount, 0),
      recentSignups: allUsers.filter(u => u.createdAt && new Date(u.createdAt) >= weekAgo).length,
      activeAlerts: alerts.filter(a => a.isActive).length
    };
  }
  
  async createAuditLog(log: Omit<InsertAuditLog, 'id' | 'createdAt'>): Promise<AuditLog> {
    const [newLog] = await db.insert(auditLogsTable)
      .values({
        adminId: log.adminId,
        adminEmail: log.adminEmail || null,
        action: log.action,
        targetUserId: log.targetUserId || null,
        targetUserEmail: log.targetUserEmail || null,
        details: log.details || null,
        ipAddress: log.ipAddress || null,
      })
      .returning();
    return newLog;
  }
  
  async getAuditLogs(filters?: { page?: number; limit?: number; action?: string; adminId?: string }): Promise<{ logs: AuditLog[]; total: number }> {
    const page = filters?.page || 1;
    const limit = filters?.limit || 50;
    const offset = (page - 1) * limit;
    
    // Get total count
    const [{ value: total }] = await db.select({ value: count() }).from(auditLogsTable);
    
    // Get paginated logs
    let logs = await db.select().from(auditLogsTable).orderBy(desc(auditLogsTable.createdAt)).limit(limit).offset(offset);
    
    // Apply in-memory filters
    if (filters?.action) {
      logs = logs.filter(l => l.action === filters.action);
    }
    
    if (filters?.adminId) {
      logs = logs.filter(l => l.adminId === filters.adminId);
    }
    
    return { logs, total: Number(total) };
  }
  
  async updateUserPreferences(userId: string, preferences: { emailAlertsEnabled?: boolean; weeklyDigestEnabled?: boolean }): Promise<User> {
    const updateData: Record<string, any> = { updatedAt: new Date() };
    
    if (preferences.emailAlertsEnabled !== undefined) {
      updateData.emailAlertsEnabled = preferences.emailAlertsEnabled;
    }
    
    if (preferences.weeklyDigestEnabled !== undefined) {
      updateData.weeklyDigestEnabled = preferences.weeklyDigestEnabled;
    }
    
    const [updatedUser] = await db.update(usersTable)
      .set(updateData)
      .where(eq(usersTable.id, userId))
      .returning();
    
    if (!updatedUser) {
      throw new Error("User not found");
    }
    return updatedUser;
  }
  
  async getMarketOutcome(marketId: string): Promise<MarketOutcome | undefined> {
    return Array.from(this.marketOutcomes.values()).find(o => o.marketId === marketId);
  }
  
  async getMarketOutcomes(filters?: { platform?: Platform; limit?: number }): Promise<MarketOutcome[]> {
    let results = Array.from(this.marketOutcomes.values());
    
    if (filters?.platform) {
      results = results.filter(o => o.platform === filters.platform);
    }
    
    results.sort((a, b) => new Date(b.resolvedAt).getTime() - new Date(a.resolvedAt).getTime());
    
    if (filters?.limit) {
      results = results.slice(0, filters.limit);
    }
    
    return results;
  }
  
  async createMarketOutcome(outcome: InsertMarketOutcome): Promise<MarketOutcome> {
    const id = randomUUID();
    const newOutcome: MarketOutcome = {
      id,
      marketId: outcome.marketId,
      platform: outcome.platform,
      resolvedAt: outcome.resolvedAt,
      winningOutcome: outcome.winningOutcome,
      resolutionSource: outcome.resolutionSource || null,
      createdAt: new Date(),
    };
    this.marketOutcomes.set(id, newOutcome);
    return newOutcome;
  }
  
  async resolveMarket(
    marketId: string, 
    outcome: { winningOutcome: string; resolvedAt: Date; resolutionSource?: string }
  ): Promise<{ market: Market; outcome: MarketOutcome }> {
    const market = this.markets.get(marketId);
    if (!market) {
      throw new Error("Market not found");
    }
    
    const updatedMarket: Market = {
      ...market,
      isResolved: true,
      resolvedAt: outcome.resolvedAt,
      status: "resolved"
    };
    this.markets.set(marketId, updatedMarket);
    
    const newOutcome = await this.createMarketOutcome({
      marketId,
      platform: market.platform,
      resolvedAt: outcome.resolvedAt,
      winningOutcome: outcome.winningOutcome,
      resolutionSource: outcome.resolutionSource || null,
    });
    
    return { market: updatedMarket, outcome: newOutcome };
  }
  
  async getUnresolvedMarkets(platform?: Platform): Promise<Market[]> {
    let allMarkets = Array.from(this.markets.values()).filter(m => !m.isResolved);
    
    if (platform) {
      allMarkets = allMarkets.filter(m => m.platform === platform);
    }
    
    return allMarkets;
  }
  
  async getMarketBetStats(): Promise<Record<string, { marketId: string; betCount: number; freshAccountBets: number }>> {
    const stats: Record<string, { marketId: string; betCount: number; freshAccountBets: number }> = {};
    
    const betsArray = Array.from(this.bets.values());
    for (const bet of betsArray) {
      if (!stats[bet.marketId]) {
        stats[bet.marketId] = { marketId: bet.marketId, betCount: 0, freshAccountBets: 0 };
      }
      stats[bet.marketId].betCount++;
      if (bet.accountAgeHours !== null && bet.accountAgeHours <= 48) {
        stats[bet.marketId].freshAccountBets++;
      }
    }
    
    return stats;
  }
}

export const storage = new MemStorage();
