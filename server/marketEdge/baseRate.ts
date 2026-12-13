/**
 * @file server/marketEdge/baseRate.ts
 * @description Base-rate and edge math for Market Edge.
 *
 * Base rate = share of past events where the word hit, with the two most
 * recent events counted double. Edge = base rate minus the ask on whichever
 * side (YES or NO) is cheaper relative to the base rate.
 */

import type { EdgeFlag } from "@shared/marketEdge";

export const THIN_DATA_MIN_EVENTS = 4;
export const WIDE_SPREAD = 0.05;
export const BIG_MOVE = 0.1;
export const LOW_VOLUME_24H = 500;

export interface Observation {
  hit: boolean;
  date: string | null;
}

/**
 * Weighted share of hits. Observations are sorted by date (oldest first);
 * the last two get weight 2, the rest weight 1. Returns null with no data.
 */
export function weightedBaseRate(observations: Observation[]): number | null {
  if (observations.length === 0) return null;
  const sorted = [...observations].sort((a, b) => dateValue(a.date) - dateValue(b.date));
  let num = 0;
  let den = 0;
  sorted.forEach((o, i) => {
    const w = i >= sorted.length - 2 ? 2 : 1;
    num += w * (o.hit ? 1 : 0);
    den += w;
  });
  return num / den;
}

function dateValue(d: string | null): number {
  if (!d) return 0;
  const v = Date.parse(d);
  return Number.isNaN(v) ? 0 : v;
}

/** An ask of 0 or 1 (or missing) means nobody is offering on that side. */
export function usableAsk(ask: number | null | undefined): number | null {
  if (ask == null || Number.isNaN(ask) || ask <= 0 || ask >= 1) return null;
  return ask;
}

export interface EdgeResult {
  edge: number | null;
  lean: "YES" | "NO" | null;
}

/**
 * Compares the base rate with the cost of each side.
 * YES edge = p - yesAsk; NO edge = (1 - p) - noAsk. Picks the larger.
 */
export function computeEdge(baseRate: number | null, yesAsk: number | null, noAsk: number | null): EdgeResult {
  if (baseRate == null) return { edge: null, lean: null };
  const ya = usableAsk(yesAsk);
  const na = usableAsk(noAsk);
  const yesEdge = ya == null ? null : baseRate - ya;
  const noEdge = na == null ? null : 1 - baseRate - na;
  if (yesEdge == null && noEdge == null) return { edge: null, lean: null };
  if (noEdge == null || (yesEdge != null && yesEdge >= noEdge)) return { edge: round4(yesEdge!), lean: "YES" };
  return { edge: round4(noEdge), lean: "NO" };
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export interface FlagInput {
  group: "mentions" | "launch" | "news";
  pastEventCount: number;
  yesBid: number | null;
  yesAsk: number | null;
  noAsk: number | null;
  priceChange24h: number | null;
  volume24h: number;
}

export function computeFlags(i: FlagInput): EdgeFlag[] {
  const flags: EdgeFlag[] = [];
  if (i.group === "mentions") {
    if (i.pastEventCount === 0) flags.push("no_history");
    else if (i.pastEventCount < THIN_DATA_MIN_EVENTS) flags.push("thin_data");
  }
  const ya = usableAsk(i.yesAsk);
  if (ya == null && usableAsk(i.noAsk) == null) flags.push("no_quotes");
  else if (ya != null && i.yesBid != null && i.yesBid > 0 && ya - i.yesBid > WIDE_SPREAD + 1e-9) flags.push("wide_spread");
  else if (ya != null && (i.yesBid == null || i.yesBid <= 0) && ya > WIDE_SPREAD) flags.push("wide_spread");
  if (i.priceChange24h != null && Math.abs(i.priceChange24h) >= BIG_MOVE && i.volume24h < LOW_VOLUME_24H) {
    flags.push("big_move_low_volume");
  }
  return flags;
}
