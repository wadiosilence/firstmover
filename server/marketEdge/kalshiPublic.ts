/**
 * @file server/marketEdge/kalshiPublic.ts
 * @description Read-only client for Kalshi's public market data API.
 * No auth, no order, portfolio or account endpoints. Backs off on HTTP 429
 * through the shared HttpClient.
 */

import { HttpClient } from "../services/httpClient";

export const KALSHI_API_BASE = "https://api.elections.kalshi.com/trade-api/v2";

export interface KalshiSeries {
  ticker: string;
  title: string;
  category?: string;
  tags?: string[] | null;
  frequency?: string;
}

/** Market as returned by the current API (prices are dollar strings). */
export interface KalshiMarketV2 {
  ticker: string;
  event_ticker: string;
  title: string;
  subtitle?: string;
  yes_sub_title?: string;
  no_sub_title?: string;
  custom_strike?: Record<string, string> | null;
  status: string;
  result?: string;
  close_time?: string;
  occurrence_datetime?: string;
  settlement_ts?: string;
  yes_bid_dollars?: string;
  yes_ask_dollars?: string;
  no_bid_dollars?: string;
  no_ask_dollars?: string;
  last_price_dollars?: string;
  previous_price_dollars?: string;
  volume_fp?: string;
  volume_24h_fp?: string;
  rules_primary?: string;
  rules_secondary?: string;
  market_type?: string;
}

export interface KalshiEventV2 {
  event_ticker: string;
  series_ticker: string;
  title: string;
  sub_title?: string;
  category?: string;
  markets?: KalshiMarketV2[] | null;
}

export function dollars(v: string | undefined | null): number | null {
  if (v == null || v === "") return null;
  const n = parseFloat(v);
  return Number.isNaN(n) ? null : n;
}

export class KalshiPublicClient {
  private http: HttpClient;

  constructor(http?: HttpClient) {
    this.http =
      http ??
      new HttpClient({
        baseUrl: KALSHI_API_BASE,
        timeout: 30000,
        maxRetries: 8,
        baseDelayMs: 1000,
        maxDelayMs: 20000,
        rateLimitMax: 600,
        minIntervalMs: 350, // ~3 requests/second, evenly spaced (Kalshi 429s on bursts)
      });
  }

  async getAllSeries(): Promise<KalshiSeries[]> {
    const res = await this.http.get<{ series: KalshiSeries[] | null }>("/series");
    return res.series ?? [];
  }

  /** Every open event, without nested markets (small payload). */
  async listOpenEvents(): Promise<KalshiEventV2[]> {
    const out: KalshiEventV2[] = [];
    let cursor = "";
    for (let page = 0; page < 500; page++) {
      const q = new URLSearchParams({ status: "open", limit: "200" });
      if (cursor) q.set("cursor", cursor);
      const res = await this.http.get<{ events: KalshiEventV2[] | null; cursor?: string }>(`/events?${q}`);
      out.push(...(res.events ?? []));
      cursor = res.cursor ?? "";
      if (!cursor) break;
    }
    return out;
  }

  /** Open events in one series, with their markets (prices + rules). */
  async getOpenEventsForSeries(seriesTicker: string): Promise<KalshiEventV2[]> {
    const q = new URLSearchParams({
      series_ticker: seriesTicker,
      status: "open",
      with_nested_markets: "true",
      limit: "200",
    });
    const res = await this.http.get<{ events: KalshiEventV2[] | null }>(`/events?${q}`);
    return res.events ?? [];
  }

  async getMarket(ticker: string): Promise<KalshiMarketV2> {
    const res = await this.http.get<{ market: KalshiMarketV2 }>(`/markets/${encodeURIComponent(ticker)}`);
    return res.market;
  }

  /** Markets by ticker (public data, up to 100 tickers per request). */
  async getMarketsByTickers(tickers: string[]): Promise<KalshiMarketV2[]> {
    const out: KalshiMarketV2[] = [];
    for (let i = 0; i < tickers.length; i += 100) {
      const q = new URLSearchParams({ tickers: tickers.slice(i, i + 100).join(","), limit: "1000" });
      const res = await this.http.get<{ markets: KalshiMarketV2[] | null }>(`/markets?${q}`);
      out.push(...(res.markets ?? []));
    }
    return out;
  }

  /** A market older than Kalshi's live-data cutoff (public /historical data). Null if not found. */
  async getHistoricalMarket(ticker: string): Promise<KalshiMarketV2 | null> {
    try {
      const res = await this.http.get<{ market?: KalshiMarketV2 }>(`/historical/markets/${encodeURIComponent(ticker)}`);
      return res.market ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Settled markets in a series. Kalshi splits these between the live API
   * (recent) and /historical (older than the historical cutoff), so read both.
   */
  async getSettledMarkets(seriesTicker: string): Promise<KalshiMarketV2[]> {
    const byTicker = new Map<string, KalshiMarketV2>();
    for (const path of ["/historical/markets", "/markets"]) {
      let cursor = "";
      for (let page = 0; page < 20; page++) {
        const q = new URLSearchParams({ series_ticker: seriesTicker, limit: "1000" });
        if (path === "/markets") q.set("status", "settled");
        if (cursor) q.set("cursor", cursor);
        const res = await this.http.get<{ markets: KalshiMarketV2[] | null; cursor?: string }>(`${path}?${q}`);
        for (const m of res.markets ?? []) {
          if (m.result === "yes" || m.result === "no") byTicker.set(m.ticker, m);
        }
        cursor = res.cursor ?? "";
        if (!cursor || (res.markets ?? []).length === 0) break;
      }
    }
    return Array.from(byTicker.values());
  }
}

export const kalshiPublic = new KalshiPublicClient();

/** Runs async work over items with a fixed number of workers. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}
