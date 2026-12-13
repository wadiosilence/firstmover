/**
 * @file server/marketEdge/scanner.ts
 * @description Runs one Market Edge scan:
 * 1. Reads Kalshi's series list and sorts series into the three groups.
 * 2. Lists open events (small payload) and keeps those in kept series.
 * 3. Fetches those series' open events with markets (prices + rules).
 * 4. Mention markets: base rate from past events -> edge on the better side.
 *    Launch/news markets: price, 24h change, volume, days to close.
 * 5. Flags thin data, wide spreads and big moves on low volume.
 */

import { randomUUID } from "crypto";
import type { EdgeGroup, EdgeRow, EdgeScanResult } from "@shared/marketEdge";
import { classifySeries } from "./classify";
import { findExclusion, isExcludedTicker } from "./exclusions";
import { computeEdge, computeFlags, weightedBaseRate } from "./baseRate";
import { parseMentionRules } from "./wordMatch";
import { dollars, mapLimit, type KalshiEventV2, type KalshiMarketV2, type KalshiPublicClient, type KalshiSeries } from "./kalshiPublic";
import { marketWord, type MentionHistoryProvider } from "./providers/history";

export interface ScannerDeps {
  kalshi: KalshiPublicClient;
  /** Tried in order; the first that supports a series is used. */
  historyProviders: MentionHistoryProvider[];
  now?: () => Date;
  log?: (msg: string) => void;
}

const SERIES_TTL_MS = 6 * 60 * 60 * 1000;
let seriesCache: { at: number; series: KalshiSeries[] } | null = null;

async function getSeries(kalshi: KalshiPublicClient): Promise<KalshiSeries[]> {
  if (seriesCache && Date.now() - seriesCache.at < SERIES_TTL_MS) return seriesCache.series;
  const series = await kalshi.getAllSeries();
  seriesCache = { at: Date.now(), series };
  return series;
}

/** "On Feb 18, 2027" -> ISO date. */
export function parseEventDate(subTitle: string | undefined): string | null {
  const m = subTitle?.match(/\b(?:On|on)\s+([A-Z][a-z]{2,8}\.?\s+\d{1,2},\s+\d{4})/);
  if (!m) return null;
  const t = Date.parse(m[1].replace(".", ""));
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function daysUntil(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.round(((t - now.getTime()) / 86400000) * 10) / 10;
}

function newsQueryFor(event: KalshiEventV2, series: KalshiSeries | undefined): string {
  const base = (event.title || series?.title || "")
    .replace(/^(will|what will|who will|when will|which)\s+/i, "")
    .replace(/\?$/, "")
    .replace(/\b(say|during|their|its|next|by|before|this year)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return base.slice(0, 120);
}

function buildRow(
  group: EdgeGroup,
  event: KalshiEventV2,
  market: KalshiMarketV2,
  series: KalshiSeries | undefined,
  now: Date,
): EdgeRow {
  const yesBid = dollars(market.yes_bid_dollars);
  const yesAsk = dollars(market.yes_ask_dollars);
  const noBid = dollars(market.no_bid_dollars);
  const noAsk = dollars(market.no_ask_dollars);
  const last = dollars(market.last_price_dollars);
  const prev = dollars(market.previous_price_dollars);
  const priceChange24h = last != null && prev != null && prev > 0 ? Math.round((last - prev) * 10000) / 10000 : null;
  const eventDate = group === "mentions" ? parseEventDate(event.sub_title) : null;
  const closeTime = eventDate ?? market.close_time ?? null;
  const label =
    group === "mentions" ? marketWord(market) : market.yes_sub_title || market.subtitle || market.title;

  return {
    group,
    marketTicker: market.ticker,
    eventTicker: event.event_ticker,
    seriesTicker: event.series_ticker,
    eventTitle: event.title,
    eventSubtitle: event.sub_title ?? null,
    marketTitle: market.title,
    label,
    closeTime,
    daysToClose: daysUntil(closeTime, now),
    yesBid,
    yesAsk,
    noBid,
    noAsk,
    lastPrice: last,
    priceChange24h,
    volume: dollars(market.volume_fp) ?? 0,
    volume24h: dollars(market.volume_24h_fp) ?? 0,
    baseRate: null,
    pastEvents: [],
    edge: null,
    lean: null,
    flags: [],
    rules: market.rules_primary ?? null,
    historySource: null,
    kalshiUrl: `https://kalshi.com/markets/${event.series_ticker.toLowerCase()}`,
    newsQuery: group === "mentions" ? null : newsQueryFor(event, series),
  };
}

export async function runEdgeScan(deps: ScannerDeps): Promise<EdgeScanResult> {
  const now = deps.now?.() ?? new Date();
  const log = deps.log ?? (() => {});
  const started = Date.now();
  const errors: string[] = [];
  let excludedCount = 0;

  // 1. Series -> group
  const allSeries = await getSeries(deps.kalshi);
  const seriesByTicker = new Map(allSeries.map((s) => [s.ticker, s]));
  const groupBySeries = new Map<string, EdgeGroup>();
  for (const s of allSeries) {
    const g = classifySeries(s);
    if (g) groupBySeries.set(s.ticker, g);
  }
  log(`${groupBySeries.size} of ${allSeries.length} series are in scope`);

  // 2. Open events in scope
  const openEvents = await deps.kalshi.listOpenEvents();
  const liveSeries = new Set<string>();
  for (const e of openEvents) {
    if (groupBySeries.has(e.series_ticker)) liveSeries.add(e.series_ticker);
  }
  log(`${openEvents.length} open events; ${liveSeries.size} in-scope series have open events`);

  // 3. Markets for those series
  const eventsBySeries = await mapLimit(Array.from(liveSeries), 3, async (ticker) => {
    try {
      return await deps.kalshi.getOpenEventsForSeries(ticker);
    } catch (err) {
      errors.push(`events ${ticker}: ${(err as Error).message.slice(0, 200)}`);
      return [] as KalshiEventV2[];
    }
  });

  const rows: EdgeRow[] = [];
  const mentionRows: Array<{ row: EdgeRow; market: KalshiMarketV2 }> = [];
  let eventsFound = 0;

  for (const events of eventsBySeries) {
    for (const event of events) {
      const group = groupBySeries.get(event.series_ticker);
      if (!group) continue;
      if (isExcludedTicker(event.event_ticker) || findExclusion(event.title, event.sub_title)) {
        excludedCount += (event.markets ?? []).length || 1;
        continue;
      }
      eventsFound++;
      for (const m of event.markets ?? []) {
        if (m.status !== "active" && m.status !== "open") continue;
        if (m.market_type && m.market_type !== "binary") continue;
        if (findExclusion(m.title, m.yes_sub_title, m.subtitle, marketWord(m))) {
          excludedCount++;
          continue;
        }
        const row = buildRow(group, event, m, seriesByTicker.get(event.series_ticker), now);
        if (group !== "mentions") {
          // Skip dead markets: nobody quoting and nothing traded.
          const quoted = (row.yesAsk ?? 0) > 0 && (row.yesAsk ?? 1) < 1;
          if (!quoted && row.volume === 0) continue;
        }
        rows.push(row);
        if (group === "mentions") mentionRows.push({ row, market: m });
      }
    }
  }

  // 4. Mention base rates (one history load per series, a few at a time)
  const mentionSeries = Array.from(new Set(mentionRows.map((r) => r.row.seriesTicker)));
  const failedSeries = new Set<string>();
  await mapLimit(mentionSeries, 2, async (seriesTicker) => {
    const provider = deps.historyProviders.find((p) => p.supports(seriesTicker));
    if (!provider) return;
    const sample = mentionRows.find((r) => r.row.seriesTicker === seriesTicker)!;
    try {
      // Warm the provider's cache for the series with one request.
      await provider.getHistory({
        seriesTicker,
        eventTicker: sample.row.eventTicker,
        word: sample.row.label,
        rules: parseMentionRules(""),
      });
    } catch (err) {
      failedSeries.add(seriesTicker);
      errors.push(`history ${seriesTicker}: ${(err as Error).message.slice(0, 200)}`);
    }
  });

  for (const { row, market } of mentionRows) {
    const provider = deps.historyProviders.find((p) => p.supports(row.seriesTicker));
    if (provider && !failedSeries.has(row.seriesTicker)) {
      const rules = parseMentionRules(`${market.rules_primary ?? ""}\n${market.rules_secondary ?? ""}`, row.label);
      try {
        row.pastEvents = await provider.getHistory({
          seriesTicker: row.seriesTicker,
          eventTicker: row.eventTicker,
          word: row.label,
          rules,
        });
        row.historySource = provider.name;
      } catch (err) {
        errors.push(`history ${row.marketTicker}: ${(err as Error).message.slice(0, 200)}`);
      }
    }
    row.baseRate = weightedBaseRate(row.pastEvents);
    const e = computeEdge(row.baseRate, row.yesAsk, row.noAsk);
    row.edge = e.edge;
    row.lean = e.lean;
  }

  // 5. Flags
  for (const row of rows) {
    row.flags = computeFlags({
      group: row.group,
      pastEventCount: row.pastEvents.length,
      yesBid: row.yesBid,
      yesAsk: row.yesAsk,
      noAsk: row.noAsk,
      priceChange24h: row.priceChange24h,
      volume24h: row.volume24h,
    });
  }

  rows.sort((a, b) => {
    if (a.group !== b.group) return a.group.localeCompare(b.group);
    if (a.group === "mentions") return (b.edge ?? -Infinity) - (a.edge ?? -Infinity);
    return Math.abs(b.priceChange24h ?? 0) - Math.abs(a.priceChange24h ?? 0) || b.volume24h - a.volume24h;
  });

  const finished = Date.now();
  return {
    runId: randomUUID(),
    startedAt: new Date(started).toISOString(),
    finishedAt: new Date(finished).toISOString(),
    durationMs: finished - started,
    seriesScanned: liveSeries.size,
    eventsFound,
    excludedCount,
    rows,
    errors,
  };
}
