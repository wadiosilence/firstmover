/**
 * @file server/marketEdge/classify.ts
 * @description Sorts Kalshi series into the three Market Edge groups using
 * Kalshi's own category and tags first, and title/ticker words second.
 * Anything that isn't clearly one of the three groups is skipped
 * (economic data, sports, politics, weather, crypto and so on).
 */

import type { EdgeGroup } from "@shared/marketEdge";
import { findExclusion, isExcludedTicker } from "./exclusions";

export interface SeriesLike {
  ticker: string;
  title: string;
  category?: string | null;
  tags?: string[] | null;
}

const SKIP_CATEGORIES = new Set([
  "Sports",
  "Politics",
  "Elections",
  "Economics",
  "Climate and Weather",
  "Crypto",
  "Commodities",
  "World",
  "Health",
  "Exotics",
  "Social",
  "Transportation",
  "Education",
]);

const COMPANY_CATEGORIES = new Set(["Companies", "Financials", "Business", "Science and Technology"]);

const MENTION_COMPANY_TAGS = new Set(["Earnings", "Earnings mentions", "Company news", "Business"]);
const MENTION_SKIP_TAGS = new Set(["Sports", "Entertainment", "Politicians", "Trump"]);
/** Fed press conferences and well-known company leaders, even when untagged. */
const MENTION_ALLOW_TICKER = /FEDMENTION|POWELL|JPOW|WALLER|WARSH|ELONMENTION|ZUCK|NADELLA|PICHAI|HUANG|BEZOS|COOKMENTION/;

// Daily market-share/token-share number series ("Market Share", "AI Labs")
// are data markets, not launches or rankings, so they're left out.
const LAUNCH_TAGS = new Set(["Product launches"]);
const LAUNCH_SKIP_TEXT = /\bshare\b|token|requests|net worth|price of/i;
const LAUNCH_TEXT =
  /app store|top (?:free |paid |grossing )?apps?|#1 app|app of the year|game of the year|ranking|ranked|top model|best model|leaderboard|lmarena|arena|release|launch|unveil|reveal|announce[sd]? (?:a |the )?new|ship(?:s|ped)? |debut/i;

const NEWS_TAGS = new Set(["CEOs", "Leadership", "Company news", "Layoffs", "M&A", "Employment", "IPOs"]);
/** Company KPI/revenue/filing-date series are numbers markets, not news. */
const NEWS_SKIP_TAGS = new Set(["KPIs", "KPI metrics", "Revenue", "Earnings & KPIs"]);
const NEWS_SKIP_TEXT = /10-q|10-k|filing date|total revenue/i;
const NEWS_TEXT =
  /\bceo\b|layoff|acquisition|acquire|merger|takeover|buyout|\bdeal\b|\bipo\b|step(?:s)? down|leaves?\b|leaving|resign|fired|ousted|board departure|bankrupt/i;

/** Returns the group for a series, or null when it should be skipped. */
export function classifySeries(series: SeriesLike): EdgeGroup | null {
  const ticker = series.ticker.toUpperCase();
  if (ticker.startsWith("KXMVE")) return null; // combo markets
  if (isExcludedTicker(ticker) || findExclusion(series.title)) return null;

  const category = series.category ?? "";
  const tags = new Set(series.tags ?? []);
  const text = `${series.title} ${series.ticker}`;
  const hasAny = (set: Set<string>) => Array.from(set).some((t) => tags.has(t));

  // 1. Mention markets
  if (category === "Mentions") {
    if (MENTION_ALLOW_TICKER.test(ticker)) return "mentions";
    if (hasAny(MENTION_SKIP_TAGS)) return null;
    if (hasAny(MENTION_COMPANY_TAGS)) return "mentions";
    return null; // untagged politicians, TV hosts, celebrities
  }

  if (SKIP_CATEGORIES.has(category)) return null;

  // App Store "of the year" style rankings live under Entertainment.
  if (category === "Entertainment") {
    return /app store|app of the year/i.test(text) || ticker.includes("APPSTORE") ? "launch" : null;
  }

  if (!COMPANY_CATEGORIES.has(category)) return null;

  // 2. Launches & rankings
  const isNumbersSeries = LAUNCH_SKIP_TEXT.test(series.title) || tags.has("Market Share");
  if (isNumbersSeries && !/top model|leaderboard|arena|app store/i.test(text)) return null;
  if (hasAny(LAUNCH_TAGS)) return "launch";
  if (tags.has("AI") && LAUNCH_TEXT.test(text)) return "launch";
  if (LAUNCH_TEXT.test(text) && (category === "Companies" || category === "Science and Technology")) return "launch";

  // 3. Company news
  if (hasAny(NEWS_SKIP_TAGS) || NEWS_SKIP_TEXT.test(text)) return null;
  if (hasAny(NEWS_TAGS)) return "news";
  if (NEWS_TEXT.test(text)) return "news";

  return null;
}
