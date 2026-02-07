/**
 * @file server/jobs/dataIngestionJob.ts
 * @description Background job for fetching real data from Polymarket and Kalshi APIs.
 * 
 * This job runs periodically to:
 * - Fetch market data from both platforms
 * - Fetch recent trading activity and bets
 * - Identify new accounts (1-28 days old based on first seen activity)
 * - Store data in the storage layer
 * 
 * Note: Account age is computed from "first seen" activity timestamp since
 * actual account creation dates are not available from these APIs.
 * This means we track when we first observed a wallet trading, not when
 * the wallet was actually created.
 */

import { storage } from "../storage";
import { polymarketClient, type PolymarketMarket, type PolymarketActivity, type PolymarketTrade } from "../services/polymarketClient";
import { kalshiClient, type KalshiMarket, type KalshiFill } from "../services/kalshiClient";
import type { InsertMarket, InsertBet, InsertTrackedUser, Platform } from "@shared/schema";
import { randomUUID } from "crypto";

interface SyncState {
  lastSyncAt: Date | null;
  lastCursor: string | null;
  lastTimestamp: Date | null;
}

const syncStates: Record<string, SyncState> = {
  "polymarket-markets": { lastSyncAt: null, lastCursor: null, lastTimestamp: null },
  "polymarket-activity": { lastSyncAt: null, lastCursor: null, lastTimestamp: null },
  "kalshi-markets": { lastSyncAt: null, lastCursor: null, lastTimestamp: null },
  "kalshi-trades": { lastSyncAt: null, lastCursor: null, lastTimestamp: null },
};

const MARKET_SYNC_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
const ACTIVITY_SYNC_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes

let marketSyncIntervalId: NodeJS.Timeout | null = null;
let activitySyncIntervalId: NodeJS.Timeout | null = null;
let isMarketSyncing = false;
let isActivitySyncing = false;

function convertPolymarketToMarket(pm: PolymarketMarket): InsertMarket & { id: string } {
  const outcomes = pm.outcomes ? JSON.parse(pm.outcomes) : ["Yes", "No"];
  const prices = pm.outcomePrices ? JSON.parse(pm.outcomePrices) : [0.5, 0.5];
  
  return {
    id: `pm-${pm.id}`,
    platform: "polymarket" as Platform,
    title: pm.question,
    description: pm.description,
    category: pm.tags?.[0]?.label ? normalizePolymarketCategory(pm.tags[0].label) : deriveCategory(pm.question, ""),
    yesPrice: parseFloat(prices[0]) || 0.5,
    noPrice: parseFloat(prices[1]) || 0.5,
    volume: parseFloat(pm.volume) || 0,
    liquidity: parseFloat(pm.liquidity) || 0,
    status: pm.closed ? "closed" : "open",
    endDate: pm.endDate,
    imageUrl: pm.image,
    slug: pm.slug,
  };
}

function deriveCategory(title: string, ticker: string): string {
  const t = title.toLowerCase();
  const tk = ticker.toUpperCase();
  
  if (tk.startsWith("KXNFL") || tk.startsWith("KXNBA") || tk.startsWith("KXNHL") || 
      tk.startsWith("KXNCAA") || tk.startsWith("KXPGA") || tk.startsWith("KXMLB") ||
      tk.startsWith("KXMVE") || tk.startsWith("KXSOC") || tk.startsWith("KXTEN") ||
      tk.startsWith("KXUFC") || tk.startsWith("KXMMA") || tk.startsWith("KXF1")) return "Sports";
  if (tk.startsWith("KXGOV") || tk.startsWith("KXPRES") || tk.startsWith("KXSEN") ||
      tk.startsWith("KXHOUSE") || tk.startsWith("KXELECT")) return "Politics";
  if (tk.startsWith("KXLOW") || tk.startsWith("KXHIGH") || tk.startsWith("KXTEMP") ||
      tk.startsWith("KXHURR") || tk.startsWith("KXRAIN") || tk.startsWith("KXSNOW")) return "Economics";
  if (tk.startsWith("KXINX") || tk.startsWith("KXCPI") || tk.startsWith("KXGDP") ||
      tk.startsWith("KXFED") || tk.startsWith("KXJOB") || tk.startsWith("KXSP")) return "Economics";
  
  if (/\b(nfl|nba|nhl|mlb|nascar|pga|football|basketball|baseball|soccer|tennis|boxing|ufc|golf|super bowl|championship|winner\??|touchdown|rushing|passing|points scored)\b/.test(t)) return "Sports";
  if (/\b(president|congress|senate|election|vote|governor|democrat|republican|trump|biden|political|government|shutdown)\b/.test(t)) return "Politics";
  if (/\b(inflation|gdp|fed|interest rate|jobs|unemployment|stock|crypto|bitcoin|economy|s&p|nasdaq|dow)\b/.test(t)) return "Economics";
  if (/\b(ai|tech|apple|google|openai|spacex|mars|rocket|software|tesla|elon)\b/.test(t)) return "Tech";
  if (/\b(movie|film|oscar|grammy|emmy|netflix|disney|box office|album|celebrity|award)\b/.test(t)) return "Entertainment";
  if (/\b(vaccine|virus|health|fda|drug|medical|climate|temperature|weather|earthquake|hurricane)\b/.test(t)) return "Science";
  
  return "General";
}

function normalizePolymarketCategory(tagLabel: string): string {
  const t = tagLabel.toLowerCase();
  if (/\b(sports|nfl|nba|nhl|mlb|soccer|tennis|golf|basketball|football|baseball|super bowl|f1|ufc|boxing|pga|ncaa)\b/.test(t)) return "Sports";
  if (/\b(politics|election|congress|senate|president|democrat|republican|government)\b/.test(t)) return "Politics";
  if (/\b(crypto|bitcoin|ethereum|defi|finance|economics|stocks|fed|inflation|market)\b/.test(t)) return "Economics";
  if (/\b(tech|ai|software|hardware|space|science|openai|google|apple|tesla)\b/.test(t)) return "Tech";
  if (/\b(entertainment|movie|film|music|tv|celebrity|pop culture|gaming)\b/.test(t)) return "Entertainment";
  if (/\b(science|health|medical|climate|weather|environment|nature)\b/.test(t)) return "Science";
  return "General";
}

function convertKalshiToMarket(km: KalshiMarket): InsertMarket & { id: string } {
  return {
    id: `ks-${km.ticker}`,
    platform: "kalshi" as Platform,
    title: km.title,
    description: km.subtitle,
    category: deriveCategory(km.title, km.event_ticker || km.ticker),
    yesPrice: km.yes_bid / 100,
    noPrice: km.no_bid / 100,
    volume: km.volume,
    liquidity: 0,
    status: km.status === "settled" ? "resolved" : km.status,
    endDate: km.close_time,
  };
}

async function syncPolymarketMarkets(): Promise<number> {
  console.log("[data-ingestion] Syncing Polymarket markets...");
  
  try {
    const markets = await polymarketClient.getMarkets({
      active: true,
      closed: false,
      limit: 200
    });
    
    const now = new Date();
    const activeMarkets = markets.filter(pm => {
      if (pm.closed) return false;
      if (pm.endDate) {
        const endDate = new Date(pm.endDate);
        if (endDate < now) return false;
      }
      return true;
    });
    
    let syncedCount = 0;
    for (const pm of activeMarkets.slice(0, 100)) {
      try {
        const market = convertPolymarketToMarket(pm);
        await storage.upsertMarket(market);
        syncedCount++;
      } catch (error) {
        console.error(`[data-ingestion] Failed to sync Polymarket market ${pm.id}:`, error);
      }
    }
    
    console.log(`[data-ingestion] Synced ${syncedCount} Polymarket markets (filtered from ${markets.length})`);
    return syncedCount;
  } catch (error) {
    console.error("[data-ingestion] Error syncing Polymarket markets:", error);
    return 0;
  }
}

async function syncKalshiMarkets(): Promise<number> {
  console.log("[data-ingestion] Syncing Kalshi markets...");
  
  try {
    const result = await kalshiClient.getMarkets({
      status: "open",
      limit: 100
    });
    
    let syncedCount = 0;
    for (const km of result.markets) {
      try {
        const market = convertKalshiToMarket(km);
        await storage.upsertMarket(market);
        syncedCount++;
      } catch (error) {
        console.error(`[data-ingestion] Failed to sync Kalshi market ${km.ticker}:`, error);
      }
    }
    
    console.log(`[data-ingestion] Synced ${syncedCount} Kalshi markets`);
    return syncedCount;
  } catch (error) {
    console.error("[data-ingestion] Error syncing Kalshi markets:", error);
    return 0;
  }
}

async function syncMarkets(): Promise<void> {
  if (isMarketSyncing) {
    console.log("[data-ingestion] Market sync already in progress, skipping...");
    return;
  }
  
  isMarketSyncing = true;
  console.log("[data-ingestion] Starting market sync...");
  
  try {
    const [pmCount, ksCount] = await Promise.all([
      syncPolymarketMarkets(),
      syncKalshiMarkets()
    ]);
    
    console.log(`[data-ingestion] Market sync complete: ${pmCount} Polymarket, ${ksCount} Kalshi`);
  } catch (error) {
    console.error("[data-ingestion] Error during market sync:", error);
  } finally {
    isMarketSyncing = false;
  }
}

async function processActivity(activity: PolymarketActivity): Promise<void> {
  const walletAddress = activity.user;
  const userId = `pm-${walletAddress.slice(0, 10)}`;
  
  let trackedUser = await storage.getTrackedUser(userId);
  const now = new Date();
  
  if (!trackedUser) {
    const activityTimestamp = new Date(activity.timestamp);
    const accountAgeMs = now.getTime() - activityTimestamp.getTime();
    const accountAgeDays = Math.floor(accountAgeMs / (24 * 60 * 60 * 1000));
    const accountAgeHours = Math.floor(accountAgeMs / (60 * 60 * 1000));
    
    if (accountAgeDays > 28) {
      return;
    }
    
    const newUser: InsertTrackedUser & { id: string } = {
      id: userId,
      platform: "polymarket",
      address: walletAddress,
      username: `User-${walletAddress.slice(0, 8)}`,
      accountCreatedAt: activityTimestamp.toISOString(),
      accountAgeDays,
      accountAgeHours,
      totalBets: 0,
      totalVolume: 0,
      openPositions: 0,
      isFollowed: false,
    };
    
    trackedUser = await storage.upsertTrackedUser(newUser);
    console.log(`[data-ingestion] Created new tracked user: ${userId} (age: ${accountAgeHours}h)`);
  }
  
  if (activity.type === "TRADE" && trackedUser) {
    const betAmount = parseFloat(activity.cash) || 0;
    const isFirstBet = (trackedUser.totalBets || 0) === 0;
    
    const market = await storage.getMarket(`pm-${activity.market}`);
    const marketTitle = market?.title || "Unknown Market";
    
    const bet: InsertBet & { id: string } = {
      id: `bet-${activity.id}`,
      userId: trackedUser.id,
      marketId: `pm-${activity.market}`,
      marketTitle,
      platform: "polymarket",
      amount: betAmount,
      side: activity.outcome === "YES" ? "yes" : "no",
      price: parseFloat(activity.price || "0.5"),
      timestamp: activity.timestamp,
      accountAgeDays: trackedUser.accountAgeDays || 0,
      accountAgeHours: trackedUser.accountAgeHours || 0,
      isFirstBet,
    };
    
    const existingBet = await storage.getBet(bet.id);
    if (!existingBet) {
      await storage.createBet(bet);
      
      const updatedUser: InsertTrackedUser & { id: string } = {
        ...trackedUser,
        totalBets: (trackedUser.totalBets || 0) + 1,
        totalVolume: (trackedUser.totalVolume || 0) + betAmount,
        ...(isFirstBet ? {
          firstBetId: bet.id,
          firstBetTimestamp: activity.timestamp,
          firstBetAmount: betAmount,
        } : {})
      };
      await storage.upsertTrackedUser(updatedUser);
      
      console.log(`[data-ingestion] Created bet: ${bet.id} ($${betAmount.toFixed(2)}${isFirstBet ? " - FIRST BET" : ""})`);
    }
  }
}

async function processTrade(trade: PolymarketTrade): Promise<void> {
  const walletAddress = trade.owner;
  const userId = `pm-${walletAddress.slice(0, 10)}`;
  
  let trackedUser = await storage.getTrackedUser(userId);
  const now = new Date();
  
  if (!trackedUser) {
    const tradeTimestamp = new Date(trade.match_time);
    const accountAgeMs = now.getTime() - tradeTimestamp.getTime();
    const accountAgeDays = Math.floor(accountAgeMs / (24 * 60 * 60 * 1000));
    const accountAgeHours = Math.floor(accountAgeMs / (60 * 60 * 1000));
    
    if (accountAgeDays > 28) {
      return;
    }
    
    const newUser: InsertTrackedUser & { id: string } = {
      id: userId,
      platform: "polymarket",
      address: walletAddress,
      username: `User-${walletAddress.slice(0, 8)}`,
      accountCreatedAt: tradeTimestamp.toISOString(),
      accountAgeDays,
      accountAgeHours,
      totalBets: 0,
      totalVolume: 0,
      openPositions: 0,
      isFollowed: false,
    };
    
    trackedUser = await storage.upsertTrackedUser(newUser);
    console.log(`[data-ingestion] Created new tracked user: ${userId} (age: ${accountAgeHours}h)`);
  }
  
  if (trackedUser) {
    const betAmount = parseFloat(trade.size) * parseFloat(trade.price);
    const isFirstBet = (trackedUser.totalBets || 0) === 0;
    
    const market = await storage.getMarket(`pm-${trade.market}`);
    const marketTitle = market?.title || "Unknown Market";
    
    const bet: InsertBet & { id: string } = {
      id: `bet-${trade.id}`,
      userId: trackedUser.id,
      marketId: `pm-${trade.market}`,
      marketTitle,
      platform: "polymarket",
      amount: betAmount,
      side: trade.outcome === "Yes" || trade.side === "BUY" ? "yes" : "no",
      price: parseFloat(trade.price),
      timestamp: trade.match_time,
      accountAgeDays: trackedUser.accountAgeDays || 0,
      accountAgeHours: trackedUser.accountAgeHours || 0,
      isFirstBet,
    };
    
    const existingBet = await storage.getBet(bet.id);
    if (!existingBet) {
      await storage.createBet(bet);
      
      const updatedUser: InsertTrackedUser & { id: string } = {
        ...trackedUser,
        totalBets: (trackedUser.totalBets || 0) + 1,
        totalVolume: (trackedUser.totalVolume || 0) + betAmount,
        ...(isFirstBet ? {
          firstBetId: bet.id,
          firstBetTimestamp: trade.match_time,
          firstBetAmount: betAmount,
        } : {})
      };
      await storage.upsertTrackedUser(updatedUser);
      
      console.log(`[data-ingestion] Created bet: ${bet.id} ($${betAmount.toFixed(2)}${isFirstBet ? " - FIRST BET" : ""})`);
    }
  }
}

async function syncPolymarketActivity(): Promise<number> {
  console.log("[data-ingestion] Syncing Polymarket activity...");
  
  try {
    const trades = await polymarketClient.getRecentTrades({
      limit: 50,
      minAmount: 100
    });
    
    let processedCount = 0;
    for (const trade of trades) {
      try {
        await processTrade(trade);
        processedCount++;
      } catch (error) {
        console.error(`[data-ingestion] Failed to process trade ${trade.id}:`, error);
      }
    }
    
    syncStates["polymarket-activity"].lastSyncAt = new Date();
    console.log(`[data-ingestion] Processed ${processedCount} Polymarket trades`);
    return processedCount;
  } catch (error) {
    console.error("[data-ingestion] Error syncing Polymarket activity:", error);
    return 0;
  }
}

/**
 * Process a Kalshi trade and store as a bet.
 * 
 * Note: Kalshi public trades endpoint doesn't expose user_id for privacy.
 * We can only track aggregate market activity without user-level tracking.
 * For user-specific tracking, you would need authenticated access to
 * the /portfolio/fills endpoint which returns your own trades only.
 * 
 * Current implementation: Store trades as anonymous bets for market activity tracking.
 */
async function processKalshiTrade(trade: KalshiFill): Promise<void> {
  const betAmount = trade.count * (trade.yes_price / 100);
  
  // Try to get market from storage, or fetch from API if not found
  let market = await storage.getMarket(`ks-${trade.ticker}`);
  
  if (!market) {
    // Fetch market on-demand from Kalshi API
    try {
      const kalshiMarket = await kalshiClient.getMarket(trade.ticker);
      if (kalshiMarket) {
        const newMarket = convertKalshiToMarket(kalshiMarket);
        await storage.upsertMarket(newMarket);
        // Re-fetch from storage to get consistent type
        market = await storage.getMarket(`ks-${trade.ticker}`);
        console.log(`[data-ingestion] Fetched missing market: ${trade.ticker} -> "${kalshiMarket.title}"`);
      }
    } catch (error) {
      // Market fetch failed, will use ticker as fallback
      console.log(`[data-ingestion] Could not fetch market ${trade.ticker}`);
    }
  }
  
  const marketTitle = market?.title || trade.ticker;
  
  const bet: InsertBet & { id: string } = {
    id: `bet-ks-${trade.trade_id}`,
    userId: "ks-anonymous",
    marketId: `ks-${trade.ticker}`,
    marketTitle,
    platform: "kalshi",
    amount: betAmount,
    side: trade.side === "yes" ? "yes" : "no",
    price: trade.yes_price / 100,
    timestamp: trade.created_time,
    accountAgeDays: 0,
    accountAgeHours: 0,
    isFirstBet: false,
  };
  
  const existingBet = await storage.getBet(bet.id);
  if (!existingBet) {
    await storage.createBet(bet);
    console.log(`[data-ingestion] Created Kalshi bet: ${bet.id} ($${betAmount.toFixed(2)})`);
  }
}

async function syncKalshiTrades(): Promise<number> {
  console.log("[data-ingestion] Syncing Kalshi trades...");
  
  try {
    const now = Date.now();
    const oneDayAgo = Math.floor((now - 24 * 60 * 60 * 1000) / 1000);
    
    const result = await kalshiClient.getTrades({
      limit: 50,
      min_ts: oneDayAgo
    });
    
    let processedCount = 0;
    for (const trade of result.trades) {
      try {
        await processKalshiTrade(trade);
        processedCount++;
      } catch (error) {
        console.error(`[data-ingestion] Failed to process Kalshi trade ${trade.trade_id}:`, error);
      }
    }
    
    syncStates["kalshi-trades"].lastSyncAt = new Date();
    console.log(`[data-ingestion] Processed ${processedCount} Kalshi trades`);
    return processedCount;
  } catch (error) {
    console.error("[data-ingestion] Error syncing Kalshi trades:", error);
    return 0;
  }
}

async function syncActivity(): Promise<void> {
  if (isActivitySyncing) {
    console.log("[data-ingestion] Activity sync already in progress, skipping...");
    return;
  }
  
  isActivitySyncing = true;
  console.log("[data-ingestion] Starting activity sync...");
  
  try {
    const [pmCount, ksCount] = await Promise.all([
      syncPolymarketActivity(),
      syncKalshiTrades()
    ]);
    console.log(`[data-ingestion] Activity sync complete: ${pmCount} Polymarket, ${ksCount} Kalshi`);
  } catch (error) {
    console.error("[data-ingestion] Error during activity sync:", error);
  } finally {
    isActivitySyncing = false;
  }
}

export function startDataIngestionJob(): void {
  console.log("[data-ingestion] Starting data ingestion background jobs...");
  
  syncMarkets();
  
  setTimeout(() => {
    syncActivity();
  }, 5000);
  
  marketSyncIntervalId = setInterval(syncMarkets, MARKET_SYNC_INTERVAL_MS);
  activitySyncIntervalId = setInterval(syncActivity, ACTIVITY_SYNC_INTERVAL_MS);
  
  console.log(`[data-ingestion] Jobs scheduled - Markets: every ${MARKET_SYNC_INTERVAL_MS / 60000}min, Activity: every ${ACTIVITY_SYNC_INTERVAL_MS / 60000}min`);
}

export function stopDataIngestionJob(): void {
  if (marketSyncIntervalId) {
    clearInterval(marketSyncIntervalId);
    marketSyncIntervalId = null;
  }
  if (activitySyncIntervalId) {
    clearInterval(activitySyncIntervalId);
    activitySyncIntervalId = null;
  }
  console.log("[data-ingestion] Background jobs stopped");
}

export async function triggerMarketSync(): Promise<void> {
  await syncMarkets();
}

export async function triggerActivitySync(): Promise<void> {
  await syncActivity();
}
