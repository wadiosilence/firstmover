/**
 * @file shared/picks.ts
 * @description Pick Scorecard: pure parsing, grading and scoring for the
 * daily Kalshi picks, plus the API types shared by server and client.
 *
 * Picks are logged by the daily picks task as rows in the "Picks" tab of the
 * Kalshi settlements sheet. Columns A-I are written by the task; columns J-Q
 * are written back by FirstMover's grader. A pick is graded once its market
 * settles on Kalshi: it wins when the lean matches the result.
 *
 * Prices are stored in dollars (0.37 = 37¢). The sheet shows cents.
 */

export type PickLean = "yes" | "no";
export type PickGroup = "mentions" | "launch" | "news" | "housing" | "other";
export type PickStatus = "open" | "won" | "lost" | "void";

export const PICK_GROUP_LABELS: Record<PickGroup, string> = {
  mentions: "Mention markets",
  launch: "Launches & rankings",
  news: "Company news",
  housing: "Housing",
  other: "Other",
};

/** Columns A-I, filled in by the daily picks task. */
export const PICKS_INPUT_HEADER = ["Date", "Ticker", "Market", "Group", "Lean", "Price (¢)", "Limit (¢)", "Est. chance", "Why"];
/** Columns J-Q, filled in by FirstMover's grader. */
export const PICKS_GRADE_HEADER = ["Status", "Result", "Right?", "P&L at limit (¢)", "Settled", "You traded", "Your P&L ($)", "Graded at"];

export interface PickInput {
  /** Pick date, YYYY-MM-DD in US Eastern time. */
  pickDate: string;
  ticker: string;
  market: string;
  group: PickGroup;
  lean: PickLean;
  /** Ask on the lean side when the pick was made, in dollars. */
  price: number | null;
  /** Suggested limit on the lean side, in dollars. */
  limit: number | null;
  /** Estimated chance the lean is right, 0-1. */
  estChance: number | null;
  why: string | null;
}

export interface PickGrade {
  status: PickStatus;
  /** Market result: yes / no, or void when Kalshi voided the market. */
  result: "yes" | "no" | "void" | null;
  settledAt: string | null;
  closeTime: string | null;
  /** Profit on one contract bought at the limit (or price if no limit), in dollars. */
  pnlAtLimit: number | null;
}

export const pickId = (p: Pick3) => `${p.pickDate}|${p.ticker}|${p.lean}`;
type Pick3 = { pickDate: string; ticker: string; lean: PickLean };

const round = (n: number, d = 4) => Math.round(n * 10 ** d) / 10 ** d;

// ---------- Parsing the sheet ----------

/** "37", "37¢", "$0.37", "0.37" -> 0.37. Whole numbers above 1 are cents. */
export function parsePrice(v: unknown): number | null {
  if (v == null) return null;
  const s = String(v).trim().replace(/[$¢c\s]/gi, "");
  if (s === "") return null;
  const n = parseFloat(s);
  if (!Number.isFinite(n) || n < 0) return null;
  const d = n > 1 ? n / 100 : n;
  return d > 0 && d < 1 ? round(d) : null;
}

/** "70%", "70", "0.7" -> 0.7. */
export function parseChance(v: unknown): number | null {
  if (v == null) return null;
  const s = String(v).trim().replace(/[%\s~]/g, "");
  if (s === "") return null;
  const n = parseFloat(s);
  if (!Number.isFinite(n) || n < 0) return null;
  const p = n > 1 ? n / 100 : n;
  return p >= 0 && p <= 1 ? round(p) : null;
}

export function parseLean(v: unknown): PickLean | null {
  const s = String(v ?? "").trim().toLowerCase();
  if (s === "yes" || s === "y") return "yes";
  if (s === "no" || s === "n") return "no";
  return null;
}

export function parseGroup(v: unknown): PickGroup {
  const s = String(v ?? "").trim().toLowerCase();
  if (s.startsWith("mention")) return "mentions";
  if (s.startsWith("launch") || s.includes("rank")) return "launch";
  if (s.includes("news") || s.includes("company")) return "news";
  if (s.includes("hous")) return "housing";
  return "other";
}

/** Accepts YYYY-MM-DD, M/D/YYYY, or a Sheets serial date number. */
export function parsePickDate(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (typeof v === "number" || /^\d{5}(\.\d+)?$/.test(String(v))) {
    const ms = Math.round((Number(v) - 25569) * 86400000); // Sheets epoch 1899-12-30
    return new Date(ms).toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return null;
}

export type ParsedRow = { ok: true; pick: PickInput } | { ok: false; reason: string };

/** Parses one sheet row (columns A-I). Blank rows return reason "blank". */
export function parsePickRow(row: unknown[]): ParsedRow {
  const cells = Array.from({ length: 9 }, (_, i) => row[i]);
  if (cells.every((c) => c == null || String(c).trim() === "")) return { ok: false, reason: "blank" };
  const pickDate = parsePickDate(cells[0]);
  const ticker = String(cells[1] ?? "").trim().toUpperCase();
  const lean = parseLean(cells[4]);
  if (!pickDate) return { ok: false, reason: "bad date" };
  if (!/^[A-Z0-9][A-Z0-9.\-_]+$/.test(ticker)) return { ok: false, reason: "bad ticker" };
  if (!lean) return { ok: false, reason: "bad lean" };
  return {
    ok: true,
    pick: {
      pickDate,
      ticker,
      market: String(cells[2] ?? "").trim() || ticker,
      group: parseGroup(cells[3]),
      lean,
      price: parsePrice(cells[5]),
      limit: parsePrice(cells[6]),
      estChance: parseChance(cells[7]),
      why: String(cells[8] ?? "").trim() || null,
    },
  };
}

// ---------- Grading ----------

/** The bits of a Kalshi market the grader needs. */
export interface MarketOutcome {
  status: string;
  result?: string | null;
  close_time?: string | null;
  settlement_ts?: string | null;
}

/** Kalshi statuses that mean the result is final. */
const FINAL = new Set(["settled", "finalized", "determined"]);

export function gradePick(p: Pick<PickInput, "lean" | "price" | "limit">, m: MarketOutcome | null): PickGrade {
  if (!m) return { status: "open", result: null, settledAt: null, closeTime: null, pnlAtLimit: null };
  const result = (m.result ?? "").toLowerCase();
  const closeTime = m.close_time ?? null;
  const settledAt = m.settlement_ts ?? null;
  if (!FINAL.has(m.status) && !(result === "yes" || result === "no")) {
    return { status: "open", result: null, settledAt: null, closeTime, pnlAtLimit: null };
  }
  if (result !== "yes" && result !== "no") {
    // Final but no yes/no result (voided or scalar): not counted.
    return FINAL.has(m.status)
      ? { status: "void", result: "void", settledAt, closeTime, pnlAtLimit: null }
      : { status: "open", result: null, settledAt: null, closeTime, pnlAtLimit: null };
  }
  const won = result === p.lean;
  const cost = p.limit ?? p.price;
  return {
    status: won ? "won" : "lost",
    result,
    settledAt,
    closeTime,
    pnlAtLimit: cost == null ? null : round(won ? 1 - cost : -cost),
  };
}

// ---------- Your trades on a pick ----------

export interface TradeFillLite {
  ticker: string;
  side: PickLean;
  count: number;
  price: number;
  createdTime: string;
}

export interface PickTrade {
  /** Contracts bought on the lean side on or after the pick date. */
  contracts: number;
  avgPrice: number | null;
  /** Your realized P&L on the whole market once it settled (from My Trades), all of your trades in it. */
  pnl: number | null;
}

/** ET date (YYYY-MM-DD) of an ISO time. */
export function etDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/**
 * Your lean-side buys on this pick's market, on or after the pick date. When
 * the same market was picked again later, `before` (the next pick's date)
 * stops a fill from counting for both picks.
 */
export function matchTrade(p: Pick3, fills: TradeFillLite[], settledPnl: Map<string, number>, before?: string): PickTrade | null {
  const mine = fills.filter((f) => {
    if (f.ticker !== p.ticker || f.side !== p.lean) return false;
    const d = etDate(f.createdTime);
    return d >= p.pickDate && (!before || d < before);
  });
  if (mine.length === 0) return null;
  const contracts = mine.reduce((a, f) => a + f.count, 0);
  const cost = mine.reduce((a, f) => a + f.count * f.price, 0);
  return {
    contracts: round(contracts, 2),
    avgPrice: contracts > 0 ? round(cost / contracts) : null,
    pnl: settledPnl.has(p.ticker) ? round(settledPnl.get(p.ticker)!, 2) : null,
  };
}

// ---------- Scorecard ----------

export interface ScoredPick extends PickInput, PickGrade {
  id: string;
  trade: PickTrade | null;
}

export interface ScoreSummary {
  picks: number;
  settled: number;
  open: number;
  void: number;
  wins: number;
  losses: number;
  winRate: number | null;
  /** Average price paid on the lean side: the market's implied chance. */
  avgPrice: number | null;
  /** Average of our own estimated chances. */
  avgEstChance: number | null;
  /** Win rate minus average price: positive means the picks beat the market. */
  edgeVsMarket: number | null;
  /** Total profit on one contract per pick at the limit, in dollars. */
  pnlAtLimit: number;
  /** pnlAtLimit divided by the total cost of those contracts. */
  roi: number | null;
  /** Mean squared error of our estimated chances (lower is better; 0.25 = coin flip). */
  brier: number | null;
  /** Same score for the market's own prices, for comparison. */
  marketBrier: number | null;
}

export interface CalibrationBucket {
  label: string;
  lo: number;
  hi: number;
  picks: number;
  wins: number;
  avgEstChance: number | null;
  winRate: number | null;
}

export interface ScorecardResponse {
  summary: ScoreSummary;
  byGroup: { group: PickGroup; summary: ScoreSummary }[];
  calibration: CalibrationBucket[];
  /** Picks you actually traded, scored the same way. */
  traded: { picks: number; settled: number; wins: number; pnl: number | null };
  picks: ScoredPick[];
  sync: {
    lastRunAt: string | null;
    lastError: string | null;
    sheetConfigured: boolean;
    skippedRows: number;
  };
}

export function summarize(picks: ScoredPick[]): ScoreSummary {
  const settled = picks.filter((p) => p.status === "won" || p.status === "lost");
  const wins = settled.filter((p) => p.status === "won").length;
  const priced = settled.filter((p) => (p.limit ?? p.price) != null);
  const costs = priced.map((p) => (p.limit ?? p.price)!);
  const withEst = settled.filter((p) => p.estChance != null);
  const avgPrice = priced.length ? costs.reduce((a, c) => a + c, 0) / priced.length : null;
  const pnl = priced.reduce((a, p) => a + (p.pnlAtLimit ?? 0), 0);
  const totalCost = costs.reduce((a, c) => a + c, 0);
  const winRate = settled.length ? wins / settled.length : null;
  const hit = (p: ScoredPick) => (p.status === "won" ? 1 : 0);
  const pricedWithMarket = settled.filter((p) => p.price != null);
  return {
    picks: picks.length,
    settled: settled.length,
    open: picks.filter((p) => p.status === "open").length,
    void: picks.filter((p) => p.status === "void").length,
    wins,
    losses: settled.length - wins,
    winRate: winRate == null ? null : round(winRate),
    avgPrice: avgPrice == null ? null : round(avgPrice),
    avgEstChance: withEst.length ? round(withEst.reduce((a, p) => a + p.estChance!, 0) / withEst.length) : null,
    edgeVsMarket: winRate != null && avgPrice != null && priced.length === settled.length ? round(winRate - avgPrice) : null,
    pnlAtLimit: round(pnl),
    roi: totalCost > 0 ? round(pnl / totalCost) : null,
    brier: withEst.length ? round(withEst.reduce((a, p) => a + (p.estChance! - hit(p)) ** 2, 0) / withEst.length) : null,
    marketBrier: pricedWithMarket.length
      ? round(pricedWithMarket.reduce((a, p) => a + (p.price! - hit(p)) ** 2, 0) / pricedWithMarket.length)
      : null,
  };
}

const BUCKETS: [number, number, string][] = [
  [0, 0.6, "Under 60%"],
  [0.6, 0.7, "60-69%"],
  [0.7, 0.8, "70-79%"],
  [0.8, 0.9, "80-89%"],
  [0.9, 1.01, "90%+"],
];

export function calibration(picks: ScoredPick[]): CalibrationBucket[] {
  const settled = picks.filter((p) => (p.status === "won" || p.status === "lost") && p.estChance != null);
  return BUCKETS.map(([lo, hi, label]) => {
    const inB = settled.filter((p) => p.estChance! >= lo && p.estChance! < hi);
    const wins = inB.filter((p) => p.status === "won").length;
    return {
      label, lo, hi: Math.min(hi, 1),
      picks: inB.length,
      wins,
      avgEstChance: inB.length ? round(inB.reduce((a, p) => a + p.estChance!, 0) / inB.length) : null,
      winRate: inB.length ? round(wins / inB.length) : null,
    };
  });
}

export function buildScorecard(picks: ScoredPick[], sync: ScorecardResponse["sync"]): ScorecardResponse {
  const groups = Array.from(new Set(picks.map((p) => p.group)));
  const traded = picks.filter((p) => p.trade);
  const tradedSettled = traded.filter((p) => p.status === "won" || p.status === "lost");
  // Your P&L is per market, so count each market once.
  const pnlByTicker = new Map(traded.filter((p) => p.trade!.pnl != null).map((p) => [p.ticker, p.trade!.pnl!]));
  const tradedPnl = Array.from(pnlByTicker.values());
  return {
    summary: summarize(picks),
    byGroup: groups.map((group) => ({ group, summary: summarize(picks.filter((p) => p.group === group)) })),
    calibration: calibration(picks),
    traded: {
      picks: traded.length,
      settled: tradedSettled.length,
      wins: tradedSettled.filter((p) => p.status === "won").length,
      pnl: tradedPnl.length ? round(tradedPnl.reduce((a, v) => a + v, 0), 2) : null,
    },
    picks: [...picks].sort((a, b) => (a.pickDate === b.pickDate ? a.ticker.localeCompare(b.ticker) : b.pickDate.localeCompare(a.pickDate))),
    sync,
  };
}

/** Values for the grader's columns J-Q of one sheet row. */
export function gradeCells(p: ScoredPick, gradedAt: string): (string | number)[] {
  const statusLabel = { open: "Open", won: "Won", lost: "Lost", void: "Void" }[p.status];
  return [
    statusLabel,
    p.result ? p.result.toUpperCase() : "",
    p.status === "won" ? "Yes" : p.status === "lost" ? "No" : "",
    p.pnlAtLimit == null ? "" : Math.round(p.pnlAtLimit * 100),
    p.settledAt ? p.settledAt.slice(0, 10) : "",
    p.trade ? `${p.trade.contracts} @ ${p.trade.avgPrice == null ? "?" : Math.round(p.trade.avgPrice * 100)}¢` : "",
    p.trade?.pnl == null ? "" : p.trade.pnl,
    gradedAt,
  ];
}
