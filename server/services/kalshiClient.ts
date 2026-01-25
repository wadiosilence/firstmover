/**
 * @file server/services/kalshiClient.ts
 * @description Kalshi API client for fetching market data and trading activity.
 * 
 * API used: https://trading-api.kalshi.com/v1
 * Auth: Token-based with RSA private key signing
 */

import { HttpClient, HttpClientError } from "./httpClient";
import crypto from "crypto";

const BASE_URL = "https://api.elections.kalshi.com/trade-api/v2";

export interface KalshiMarket {
  ticker: string;
  event_ticker: string;
  market_type: string;
  title: string;
  subtitle: string;
  yes_sub_title: string;
  no_sub_title: string;
  open_time: string;
  close_time: string;
  expiration_time: string;
  status: "open" | "closed" | "settled";
  response_price_units: string;
  notional_value: number;
  tick_size: number;
  yes_bid: number;
  yes_ask: number;
  no_bid: number;
  no_ask: number;
  last_price: number;
  previous_yes_bid: number;
  previous_yes_ask: number;
  previous_price: number;
  volume: number;
  volume_24h: number;
  open_interest: number;
  result?: string;
  cap_strike?: number;
  floor_strike?: number;
  strike_type?: string;
}

export interface KalshiEvent {
  event_ticker: string;
  series_ticker: string;
  sub_title: string;
  title: string;
  mutually_exclusive: boolean;
  category: string;
  markets: KalshiMarket[];
}

export interface KalshiFill {
  trade_id: string;
  order_id: string;
  ticker: string;
  side: "yes" | "no";
  action: "buy" | "sell";
  count: number;
  yes_price: number;
  no_price: number;
  is_taker: boolean;
  created_time: string;
}

export interface KalshiOrder {
  order_id: string;
  user_id: string;
  ticker: string;
  status: "resting" | "canceled" | "executed" | "pending";
  yes_price: number;
  no_price: number;
  side: "yes" | "no";
  action: "buy" | "sell";
  type: "limit" | "market";
  count: number;
  remaining_count: number;
  created_time: string;
  expiration_time?: string;
}

export interface KalshiPosition {
  ticker: string;
  position: number;
  market_exposure: number;
  resting_order_count: number;
  realized_pnl: number;
  total_traded: number;
}

class KalshiClient {
  private client: HttpClient;
  private apiKeyId: string | null = null;
  private privateKey: string | null = null;
  private accessToken: string | null = null;
  private tokenExpiresAt: number = 0;

  constructor() {
    this.client = new HttpClient({
      baseUrl: BASE_URL,
      timeout: 30000,
      maxRetries: 3
    });

    this.loadCredentials();
  }

  private loadCredentials(): void {
    this.apiKeyId = process.env.KALSHI_API_KEY_ID || null;
    this.privateKey = process.env.KALSHI_PRIVATE_KEY || null;
    
    if (this.apiKeyId && this.privateKey) {
      console.log("[kalshi] API credentials loaded");
    } else {
      console.log("[kalshi] No API credentials found - using public endpoints only");
    }
  }

  private async refreshToken(): Promise<void> {
    if (!this.apiKeyId || !this.privateKey) {
      throw new Error("Kalshi API credentials not configured");
    }

    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const message = `${timestamp}POST/trade-api/v2/login`;
      
      const sign = crypto.createSign("RSA-SHA256");
      sign.update(message);
      const signature = sign.sign(this.privateKey, "base64");

      const response = await this.client.post<{
        token: string;
        member_id: string;
      }>("/login", {
        key_id: this.apiKeyId
      }, {
        headers: {
          "KALSHI-ACCESS-KEY": this.apiKeyId,
          "KALSHI-ACCESS-SIGNATURE": signature,
          "KALSHI-ACCESS-TIMESTAMP": String(timestamp)
        }
      });

      this.accessToken = response.token;
      this.tokenExpiresAt = Date.now() + 25 * 60 * 1000;
      
      console.log("[kalshi] Access token refreshed");
    } catch (error) {
      console.error("[kalshi] Failed to refresh token:", error);
      throw error;
    }
  }

  private async ensureAuthenticated(): Promise<void> {
    if (!this.apiKeyId || !this.privateKey) {
      throw new Error("Kalshi API credentials not configured");
    }

    if (!this.accessToken || Date.now() >= this.tokenExpiresAt) {
      await this.refreshToken();
    }
  }

  private getAuthHeaders(): Record<string, string> {
    if (!this.accessToken) {
      return {};
    }
    return {
      Authorization: `Bearer ${this.accessToken}`
    };
  }

  async getMarkets(params?: {
    limit?: number;
    cursor?: string;
    event_ticker?: string;
    series_ticker?: string;
    status?: "open" | "closed" | "settled";
  }): Promise<{ markets: KalshiMarket[]; cursor?: string }> {
    const queryParams = new URLSearchParams();
    if (params?.limit) queryParams.set("limit", String(params.limit));
    if (params?.cursor) queryParams.set("cursor", params.cursor);
    if (params?.event_ticker) queryParams.set("event_ticker", params.event_ticker);
    if (params?.series_ticker) queryParams.set("series_ticker", params.series_ticker);
    if (params?.status) queryParams.set("status", params.status);
    
    const query = queryParams.toString();
    const path = `/markets${query ? `?${query}` : ""}`;
    
    return this.client.get<{ markets: KalshiMarket[]; cursor?: string }>(path);
  }

  async getMarket(ticker: string): Promise<KalshiMarket> {
    const result = await this.client.get<{ market: KalshiMarket }>(`/markets/${ticker}`);
    return result.market;
  }

  async getEvents(params?: {
    limit?: number;
    cursor?: string;
    status?: "open" | "closed" | "settled";
    series_ticker?: string;
    with_nested_markets?: boolean;
  }): Promise<{ events: KalshiEvent[]; cursor?: string }> {
    const queryParams = new URLSearchParams();
    if (params?.limit) queryParams.set("limit", String(params.limit));
    if (params?.cursor) queryParams.set("cursor", params.cursor);
    if (params?.status) queryParams.set("status", params.status);
    if (params?.series_ticker) queryParams.set("series_ticker", params.series_ticker);
    if (params?.with_nested_markets !== undefined) {
      queryParams.set("with_nested_markets", String(params.with_nested_markets));
    }
    
    const query = queryParams.toString();
    const path = `/events${query ? `?${query}` : ""}`;
    
    return this.client.get<{ events: KalshiEvent[]; cursor?: string }>(path);
  }

  async getFills(params?: {
    ticker?: string;
    limit?: number;
    cursor?: string;
    min_ts?: number;
    max_ts?: number;
  }): Promise<{ fills: KalshiFill[]; cursor?: string }> {
    await this.ensureAuthenticated();
    
    const queryParams = new URLSearchParams();
    if (params?.ticker) queryParams.set("ticker", params.ticker);
    if (params?.limit) queryParams.set("limit", String(params.limit));
    if (params?.cursor) queryParams.set("cursor", params.cursor);
    if (params?.min_ts) queryParams.set("min_ts", String(params.min_ts));
    if (params?.max_ts) queryParams.set("max_ts", String(params.max_ts));
    
    const query = queryParams.toString();
    const path = `/portfolio/fills${query ? `?${query}` : ""}`;
    
    return this.client.get<{ fills: KalshiFill[]; cursor?: string }>(path, {
      headers: this.getAuthHeaders()
    });
  }

  async getPositions(): Promise<{ market_positions: KalshiPosition[] }> {
    await this.ensureAuthenticated();
    
    return this.client.get<{ market_positions: KalshiPosition[] }>(
      "/portfolio/positions",
      { headers: this.getAuthHeaders() }
    );
  }

  async getBalance(): Promise<{ balance: number; portfolio_value: number }> {
    await this.ensureAuthenticated();
    
    return this.client.get<{ balance: number; portfolio_value: number }>(
      "/portfolio/balance",
      { headers: this.getAuthHeaders() }
    );
  }

  async getTrades(params?: {
    ticker?: string;
    limit?: number;
    cursor?: string;
    min_ts?: number;
    max_ts?: number;
  }): Promise<{ trades: KalshiFill[]; cursor?: string }> {
    const queryParams = new URLSearchParams();
    if (params?.ticker) queryParams.set("ticker", params.ticker);
    if (params?.limit) queryParams.set("limit", String(params.limit));
    if (params?.cursor) queryParams.set("cursor", params.cursor);
    if (params?.min_ts) queryParams.set("min_ts", String(params.min_ts));
    if (params?.max_ts) queryParams.set("max_ts", String(params.max_ts));
    
    const query = queryParams.toString();
    const path = `/markets/trades${query ? `?${query}` : ""}`;
    
    return this.client.get<{ trades: KalshiFill[]; cursor?: string }>(path);
  }

  isConfigured(): boolean {
    return !!(this.apiKeyId && this.privateKey);
  }

  isPublicOnly(): boolean {
    return !this.isConfigured();
  }
}

export const kalshiClient = new KalshiClient();
