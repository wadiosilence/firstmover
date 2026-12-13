/**
 * @file shared/marketEdge.ts
 * @description API types for the Market Edge scanner, shared by server and client.
 */

export type EdgeGroup = "mentions" | "launch" | "news";

export const EDGE_GROUP_LABELS: Record<EdgeGroup, string> = {
  mentions: "Mention markets",
  launch: "Launches & rankings",
  news: "Company news",
};

export type EdgeFlag =
  | "thin_data" // fewer than 4 past events
  | "no_history" // no past events found at all
  | "wide_spread" // yes ask minus yes bid over 5 cents
  | "big_move_low_volume" // large 24h price move on little volume
  | "no_quotes"; // nobody is offering on either side

export const EDGE_FLAG_LABELS: Record<EdgeFlag, string> = {
  thin_data: "Thin data",
  no_history: "No history",
  wide_spread: "Wide spread",
  big_move_low_volume: "Move on low volume",
  no_quotes: "No quotes",
};

/** One past event used for a mention market's base rate. */
export interface PastEventObservation {
  eventTicker: string;
  title: string;
  date: string | null; // ISO
  hit: boolean;
  /** Number of mentions, when a transcript source gives counts. */
  count?: number;
  /** Transcript snippets around the matches, when a transcript source exists. */
  snippets?: string[];
  source: string; // e.g. "kalshi-settlement", "fed-transcript"
  url?: string;
}

export interface EdgeRow {
  group: EdgeGroup;
  marketTicker: string;
  eventTicker: string;
  seriesTicker: string;
  eventTitle: string;
  eventSubtitle: string | null;
  marketTitle: string;
  /** Mention markets: the word or phrase. Other groups: the option name. */
  label: string;
  /** Mention markets: the event date (from Kalshi's "On Feb 18, 2027"). Others: market close time. */
  closeTime: string | null;
  daysToClose: number | null;
  yesBid: number | null;
  yesAsk: number | null;
  noBid: number | null;
  noAsk: number | null;
  lastPrice: number | null;
  priceChange24h: number | null;
  volume: number;
  volume24h: number;
  /** Mention markets only. */
  baseRate: number | null;
  pastEvents: PastEventObservation[];
  edge: number | null;
  lean: "YES" | "NO" | null;
  flags: EdgeFlag[];
  rules: string | null;
  /** Which history provider produced pastEvents. */
  historySource: string | null;
  kalshiUrl: string;
  newsQuery: string | null;
}

export interface EdgeScanResult {
  runId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  seriesScanned: number;
  eventsFound: number;
  excludedCount: number;
  rows: EdgeRow[];
  errors: string[];
}

export interface EdgeScanStatus {
  running: boolean;
  lastResult: EdgeScanResult | null;
  nextRunAt: string | null;
}

export interface NewsItem {
  title: string;
  url: string;
  source: string | null;
  publishedAt: string | null;
}
