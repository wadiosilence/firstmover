/**
 * @file server/services/polymarketClient.ts
 * @description Polymarket API client for fetching market data, prices, and user activity.
 * 
 * APIs used:
 * - Gamma API (no auth): Market metadata, events
 * - CLOB API (no auth for reads): Prices, order books
 * - Data API (auth required): User positions, activity
 */

import { HttpClient } from "./httpClient";

const GAMMA_BASE_URL = "https://gamma-api.polymarket.com";
const CLOB_BASE_URL = "https://clob.polymarket.com";
const DATA_BASE_URL = "https://data-api.polymarket.com";

export interface PolymarketMarket {
  id: string;
  question: string;
  conditionId: string;
  slug: string;
  resolutionSource: string;
  endDate: string;
  liquidity: string;
  volume: string;
  volume24hr: string;
  outcomes: string;
  outcomePrices: string;
  clob_token_ids: string;
  active: boolean;
  closed: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  new: boolean;
  featured: boolean;
  image: string;
  icon: string;
  description: string;
  tags: Array<{ id: string; label: string; slug: string }>;
}

export interface PolymarketEvent {
  id: string;
  slug: string;
  title: string;
  startDate: string;
  endDate: string;
  image: string;
  icon: string;
  description: string;
  markets: PolymarketMarket[];
}

export interface PolymarketPrice {
  price: string;
  side: "BUY" | "SELL";
}

export interface PolymarketOrderBook {
  market: string;
  asset_id: string;
  bids: Array<{ price: string; size: string }>;
  asks: Array<{ price: string; size: string }>;
}

export interface PolymarketActivity {
  id: string;
  user: string;
  market: string;
  asset: string;
  type: "TRADE" | "SPLIT" | "MERGE" | "REDEEM" | "REWARD" | "CONVERSION";
  side?: "BUY" | "SELL";
  outcome?: "YES" | "NO";
  timestamp: string;
  transactionHash: string;
  tokens: string;
  cash: string;
  price?: string;
}

export interface PolymarketPosition {
  user: string;
  market: string;
  asset: string;
  outcome: string;
  tokens: string;
  avgPrice: string;
  initialCash: string;
  currentCash: string;
  cashPnl: string;
  percentPnl: string;
}

export interface PolymarketTrade {
  id: string;
  taker_order_id: string;
  market: string;
  asset_id: string;
  side: "BUY" | "SELL";
  size: string;
  fee_rate_bps: string;
  price: string;
  status: string;
  match_time: string;
  last_update: string;
  outcome: string;
  bucket_index: number;
  owner: string;
  maker_address: string;
  transaction_hash: string;
  trader_side: string;
  type: string;
}

class PolymarketClient {
  private gammaClient: HttpClient;
  private clobClient: HttpClient;
  private dataClient: HttpClient;
  private isInitialized = false;

  constructor() {
    this.gammaClient = new HttpClient({
      baseUrl: GAMMA_BASE_URL,
      timeout: 30000,
      maxRetries: 3
    });

    this.clobClient = new HttpClient({
      baseUrl: CLOB_BASE_URL,
      timeout: 30000,
      maxRetries: 3
    });

    this.dataClient = new HttpClient({
      baseUrl: DATA_BASE_URL,
      timeout: 30000,
      maxRetries: 3
    });
  }

  async getMarkets(params?: {
    active?: boolean;
    closed?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<PolymarketMarket[]> {
    const queryParams = new URLSearchParams();
    if (params?.active !== undefined) queryParams.set("active", String(params.active));
    if (params?.closed !== undefined) queryParams.set("closed", String(params.closed));
    if (params?.limit) queryParams.set("limit", String(params.limit));
    if (params?.offset) queryParams.set("offset", String(params.offset));
    
    const query = queryParams.toString();
    const path = `/markets${query ? `?${query}` : ""}`;
    
    return this.gammaClient.get<PolymarketMarket[]>(path);
  }

  async getMarket(marketId: string): Promise<PolymarketMarket> {
    return this.gammaClient.get<PolymarketMarket>(`/markets/${marketId}`);
  }

  async getEvents(params?: {
    active?: boolean;
    closed?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<PolymarketEvent[]> {
    const queryParams = new URLSearchParams();
    if (params?.active !== undefined) queryParams.set("active", String(params.active));
    if (params?.closed !== undefined) queryParams.set("closed", String(params.closed));
    if (params?.limit) queryParams.set("limit", String(params.limit));
    if (params?.offset) queryParams.set("offset", String(params.offset));
    
    const query = queryParams.toString();
    const path = `/events${query ? `?${query}` : ""}`;
    
    return this.gammaClient.get<PolymarketEvent[]>(path);
  }

  async getPrice(tokenId: string, side: "BUY" | "SELL" = "BUY"): Promise<string> {
    const queryParams = new URLSearchParams({
      token_id: tokenId,
      side
    });
    
    const result = await this.clobClient.get<{ price: string }>(`/price?${queryParams}`);
    return result.price;
  }

  async getOrderBook(tokenId: string): Promise<PolymarketOrderBook> {
    const queryParams = new URLSearchParams({ token_id: tokenId });
    return this.clobClient.get<PolymarketOrderBook>(`/book?${queryParams}`);
  }

  async getMidpoint(tokenId: string): Promise<string> {
    const queryParams = new URLSearchParams({ token_id: tokenId });
    const result = await this.clobClient.get<{ mid: string }>(`/midpoint?${queryParams}`);
    return result.mid;
  }

  async getActivity(params: {
    user?: string;
    market?: string;
    type?: "TRADE" | "SPLIT" | "MERGE" | "REDEEM" | "REWARD" | "CONVERSION";
    side?: "BUY" | "SELL";
    start?: number;
    end?: number;
    limit?: number;
    cursor?: string;
  }): Promise<{ data: PolymarketActivity[]; nextCursor?: string }> {
    const queryParams = new URLSearchParams();
    if (params.user) queryParams.set("user", params.user);
    if (params.market) queryParams.set("market", params.market);
    if (params.type) queryParams.set("type", params.type);
    if (params.side) queryParams.set("side", params.side);
    if (params.start) queryParams.set("start", String(params.start));
    if (params.end) queryParams.set("end", String(params.end));
    if (params.limit) queryParams.set("limit", String(params.limit));
    if (params.cursor) queryParams.set("cursor", params.cursor);
    
    const query = queryParams.toString();
    const path = `/activity${query ? `?${query}` : ""}`;
    
    const result = await this.dataClient.get<{
      data: PolymarketActivity[];
      nextCursor?: string;
    }>(path);
    
    return result;
  }

  async getPositions(user: string): Promise<PolymarketPosition[]> {
    const queryParams = new URLSearchParams({ user });
    return this.dataClient.get<PolymarketPosition[]>(`/positions?${queryParams}`);
  }

  async getRecentTrades(params?: {
    limit?: number;
    minAmount?: number;
    tokenId?: string;
  }): Promise<PolymarketTrade[]> {
    try {
      const queryParams = new URLSearchParams();
      if (params?.tokenId) queryParams.set("asset_id", params.tokenId);
      
      const query = queryParams.toString();
      const path = `/trades${query ? `?${query}` : ""}`;
      
      const trades = await this.clobClient.get<PolymarketTrade[]>(path);
      
      let filteredTrades = trades;
      if (params?.minAmount) {
        filteredTrades = trades.filter(t => {
          const amount = parseFloat(t.size) * parseFloat(t.price);
          return amount >= params.minAmount!;
        });
      }
      
      if (params?.limit && filteredTrades.length > params.limit) {
        filteredTrades = filteredTrades.slice(0, params.limit);
      }
      
      return filteredTrades;
    } catch (error) {
      console.error("[polymarket] Error fetching trades:", error);
      return [];
    }
  }
  
  async getTradesForMarket(tokenId: string, limit?: number): Promise<PolymarketTrade[]> {
    return this.getRecentTrades({ tokenId, limit });
  }

  isConfigured(): boolean {
    return true;
  }
}

export const polymarketClient = new PolymarketClient();
