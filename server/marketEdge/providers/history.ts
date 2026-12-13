/**
 * @file server/marketEdge/providers/history.ts
 * @description Where mention markets get their history from.
 *
 * Every source sits behind MentionHistoryProvider so it can be swapped:
 * - KalshiSettlementHistoryProvider (Phase 1): how the same word settled in
 *   past events of the same Kalshi series, under the same rules.
 * - TranscriptHistoryProvider (ready for Phase 2): runs the word matcher over
 *   past transcripts from any TranscriptSource (FMP earnings calls, Fed press
 *   conference PDFs). No source is wired in yet.
 */

import type { PastEventObservation } from "@shared/marketEdge";
import { countMentions, wordAlternatives, type MentionRules, type Transcript } from "../wordMatch";
import type { KalshiMarketV2 } from "../kalshiPublic";

export interface HistoryRequest {
  seriesTicker: string;
  eventTicker: string;
  word: string;
  rules: MentionRules;
}

export interface MentionHistoryProvider {
  readonly name: string;
  supports(seriesTicker: string): boolean;
  /** Past events, oldest first. Empty when there is no history. */
  getHistory(req: HistoryRequest): Promise<PastEventObservation[]>;
}

// ---------------------------------------------------------------------------
// Word identity across events
// ---------------------------------------------------------------------------

/** Normalizes a strike label so "Tariff" and "tariff " compare equal. */
export function wordKey(word: string): string {
  const count = word.match(/(\d+)\s*\+/)?.[1] ?? "1";
  const alts = wordAlternatives(word)
    .map((w) => w.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim())
    .sort();
  return `${alts.join("|")}#${count}`;
}

/** Same word if keys match, or they share an alternative and the same count. */
export function sameWord(a: string, b: string): boolean {
  const ka = wordKey(a);
  const kb = wordKey(b);
  if (ka === kb) return true;
  const [altsA, countA] = ka.split("#");
  const [altsB, countB] = kb.split("#");
  if (countA !== countB) return false;
  const setB = new Set(altsB.split("|"));
  return altsA.split("|").some((x) => setB.has(x));
}

export function marketWord(m: Pick<KalshiMarketV2, "custom_strike" | "yes_sub_title" | "subtitle">): string {
  const cs = m.custom_strike ?? {};
  return cs["Word"] ?? cs["word"] ?? Object.values(cs)[0] ?? m.yes_sub_title ?? m.subtitle ?? "";
}

// ---------------------------------------------------------------------------
// Phase 1: Kalshi's own settlement history
// ---------------------------------------------------------------------------

export interface SettledRow {
  ticker: string;
  seriesTicker: string;
  eventTicker: string;
  word: string;
  result: "yes" | "no";
  closeTime: string | null;
  title: string | null;
}

/** Cache for settled markets (Postgres in the app, in-memory in tests). */
export interface SettledMarketStore {
  getSettled(seriesTicker: string): Promise<SettledRow[]>;
  lastFetchedAt(seriesTicker: string): Promise<Date | null>;
  saveSettled(seriesTicker: string, rows: SettledRow[]): Promise<void>;
}

export interface SettledMarketSource {
  getSettledMarkets(seriesTicker: string): Promise<KalshiMarketV2[]>;
}

export function toSettledRow(seriesTicker: string, m: KalshiMarketV2): SettledRow {
  return {
    ticker: m.ticker,
    seriesTicker,
    eventTicker: m.event_ticker,
    word: marketWord(m),
    result: m.result === "yes" ? "yes" : "no",
    closeTime: m.close_time ?? m.settlement_ts ?? null,
    title: m.title ?? null,
  };
}

/** Builds per-event observations for one word from settled rows. */
export function observationsFromSettled(rows: SettledRow[], word: string, currentEventTicker: string): PastEventObservation[] {
  const byEvent = new Map<string, SettledRow>();
  for (const r of rows) {
    if (r.eventTicker === currentEventTicker) continue;
    if (!sameWord(r.word, word)) continue;
    const prev = byEvent.get(r.eventTicker);
    // If an event somehow lists the word twice, a YES wins.
    if (!prev || (prev.result === "no" && r.result === "yes")) byEvent.set(r.eventTicker, r);
  }
  return Array.from(byEvent.values())
    .sort((a, b) => Date.parse(a.closeTime ?? "") - Date.parse(b.closeTime ?? ""))
    .map((r) => ({
      eventTicker: r.eventTicker,
      title: r.title ?? r.eventTicker,
      date: r.closeTime,
      hit: r.result === "yes",
      source: "kalshi-settlement",
      url: `https://kalshi.com/markets/${r.seriesTicker.toLowerCase()}`,
    }));
}

export class KalshiSettlementHistoryProvider implements MentionHistoryProvider {
  readonly name = "Kalshi settlements";
  private inflight = new Map<string, Promise<SettledRow[]>>();

  constructor(
    private source: SettledMarketSource,
    private store: SettledMarketStore,
    private maxAgeMs = 12 * 60 * 60 * 1000,
  ) {}

  supports(): boolean {
    return true;
  }

  /** Loads (and caches) every settled market in a series. */
  loadSeries(seriesTicker: string): Promise<SettledRow[]> {
    let p = this.inflight.get(seriesTicker);
    if (!p) {
      p = this.loadSeriesUncached(seriesTicker).finally(() => this.inflight.delete(seriesTicker));
      this.inflight.set(seriesTicker, p);
    }
    return p;
  }

  private async loadSeriesUncached(seriesTicker: string): Promise<SettledRow[]> {
    const last = await this.store.lastFetchedAt(seriesTicker);
    if (last && Date.now() - last.getTime() < this.maxAgeMs) {
      return this.store.getSettled(seriesTicker);
    }
    const markets = await this.source.getSettledMarkets(seriesTicker);
    const rows = markets.map((m) => toSettledRow(seriesTicker, m));
    await this.store.saveSettled(seriesTicker, rows);
    return this.store.getSettled(seriesTicker);
  }

  async getHistory(req: HistoryRequest): Promise<PastEventObservation[]> {
    const rows = await this.loadSeries(req.seriesTicker);
    return observationsFromSettled(rows, req.word, req.eventTicker);
  }
}

export class MemorySettledStore implements SettledMarketStore {
  private rows = new Map<string, SettledRow[]>();
  private fetched = new Map<string, Date>();
  async getSettled(s: string) {
    return this.rows.get(s) ?? [];
  }
  async lastFetchedAt(s: string) {
    return this.fetched.get(s) ?? null;
  }
  async saveSettled(s: string, rows: SettledRow[]) {
    const merged = new Map((this.rows.get(s) ?? []).map((r) => [r.ticker, r]));
    rows.forEach((r) => merged.set(r.ticker, r));
    this.rows.set(s, Array.from(merged.values()));
    this.fetched.set(s, new Date());
  }
}

// ---------------------------------------------------------------------------
// Phase 2 hook: transcripts
// ---------------------------------------------------------------------------

export interface PastTranscript {
  eventTitle: string;
  date: string;
  transcript: Transcript;
  url?: string;
}

/** A place to get past transcripts of the same kind of event. */
export interface TranscriptSource {
  readonly name: string;
  supports(seriesTicker: string): boolean;
  /** Most recent first is fine; the provider sorts. */
  getPastTranscripts(seriesTicker: string, limit: number): Promise<PastTranscript[]>;
}

export class TranscriptHistoryProvider implements MentionHistoryProvider {
  readonly name: string;
  constructor(private source: TranscriptSource, private limit = 6) {
    this.name = source.name;
  }
  supports(seriesTicker: string): boolean {
    return this.source.supports(seriesTicker);
  }
  async getHistory(req: HistoryRequest): Promise<PastEventObservation[]> {
    const transcripts = await this.source.getPastTranscripts(req.seriesTicker, this.limit);
    return transcripts
      .map((t) => {
        const c = countMentions(t.transcript, req.word, req.rules);
        return {
          eventTicker: `${req.seriesTicker}:${t.date}`,
          title: t.eventTitle,
          date: t.date,
          hit: c.hit,
          count: c.count,
          snippets: c.snippets,
          source: this.source.name,
          url: t.url,
        };
      })
      .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  }
}
