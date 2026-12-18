/**
 * @file shared/myTrades.ts
 * @description Pure P&L math and API types for My Trades.
 *
 * Kalshi nets YES against NO in the same market: selling YES shows up as a
 * fill with outcome_side "no" at the NO price, and each YES+NO pair pays out
 * $1 when it is netted. So per market:
 *   cost   = sum(count * price) over every fill (price of the fill's side)
 *   pairs  = min(yes contracts acquired, no contracts acquired)
 *   P&L    = settlement payout + pairs * $1 - cost - fees
 * When no fills are on record (older than Kalshi's live-data cutoff), the
 * settlement's own yes/no cost totals are used instead.
 */

export type Side = "yes" | "no";

export interface FillLite {
  ticker: string;
  side: Side;
  count: number;
  price: number;
  fee: number;
  createdTime: string;
}

export interface SettlementLite {
  ticker: string;
  eventTicker: string | null;
  marketResult: string;
  side: Side;
  count: number;
  yesCount: number;
  yesTotalCost: number;
  noCount: number;
  noTotalCost: number;
  revenue: number;
  fee: number;
  settledTime: string;
}

export interface SettledMarketPnl {
  ticker: string;
  eventTicker: string | null;
  title: string | null;
  side: Side;
  count: number;
  marketResult: string;
  avgCost: number | null;
  cost: number;
  payout: number;
  fees: number;
  pnl: number;
  won: boolean;
  fillCount: number;
  /** "fills" = computed from your fills; "settlement" = from Kalshi's totals. */
  basis: "fills" | "settlement";
  settledTime: string;
}

export interface OpenPositionView {
  ticker: string;
  title: string | null;
  side: Side;
  count: number;
  avgCost: number | null;
  /** Bid on the side you hold (what you could sell for now). */
  currentPrice: number | null;
  lastPrice: number | null;
  costBasis: number | null;
  marketValue: number | null;
  unrealizedPnl: number | null;
  closeTime: string | null;
}

export interface MyTradesTotals {
  settledMarkets: number;
  wins: number;
  losses: number;
  winRate: number | null;
  totalPnl: number;
  totalFees: number;
  openPositions: number;
  openCost: number;
  openValue: number | null;
  unrealizedPnl: number | null;
}

export interface MyTradesSyncStatus {
  configured: boolean;
  running: boolean;
  lastRun: {
    id: string;
    trigger: string;
    startedAt: string;
    finishedAt: string | null;
    status: string;
    counts: Record<string, number>;
    error: string | null;
  } | null;
  nextRunAt: string | null;
  sheetsExport: boolean;
}

export interface MyTradesResponse {
  sync: MyTradesSyncStatus;
  balance: number | null;
  portfolioValue: number | null;
  totals: MyTradesTotals;
  open: OpenPositionView[];
  settled: SettledMarketPnl[];
  fillCount: number;
  oldestFill: string | null;
}

const round = (n: number) => Math.round(n * 1e6) / 1e6;

export function computeSettledPnl(s: SettlementLite, fills: FillLite[], title: string | null = null): SettledMarketPnl {
  const mine = fills.filter((f) => f.ticker === s.ticker);
  if (mine.length > 0) {
    let yesQty = 0, yesCost = 0, noQty = 0, noCost = 0, fees = 0;
    for (const f of mine) {
      if (f.side === "yes") { yesQty += f.count; yesCost += f.count * f.price; }
      else { noQty += f.count; noCost += f.count * f.price; }
      fees += f.fee;
    }
    const pairs = Math.min(yesQty, noQty);
    const cost = yesCost + noCost;
    const pnl = s.revenue + pairs - cost - fees;
    const heldQty = s.side === "yes" ? yesQty : noQty;
    const heldCost = s.side === "yes" ? yesCost : noCost;
    return {
      ticker: s.ticker, eventTicker: s.eventTicker, title,
      side: s.side, count: s.count, marketResult: s.marketResult,
      avgCost: heldQty > 0 ? round(heldCost / heldQty) : null,
      cost: round(cost), payout: round(s.revenue + pairs), fees: round(fees),
      pnl: round(pnl), won: pnl > 0, fillCount: mine.length, basis: "fills",
      settledTime: s.settledTime,
    };
  }
  const cost = s.yesTotalCost + s.noTotalCost;
  const pnl = s.revenue - cost - s.fee;
  const heldQty = s.side === "yes" ? s.yesCount : s.noCount;
  const heldCost = s.side === "yes" ? s.yesTotalCost : s.noTotalCost;
  return {
    ticker: s.ticker, eventTicker: s.eventTicker, title,
    side: s.side, count: s.count, marketResult: s.marketResult,
    avgCost: heldQty > 0 ? round(heldCost / heldQty) : null,
    cost: round(cost), payout: round(s.revenue), fees: round(s.fee),
    pnl: round(pnl), won: pnl > 0, fillCount: 0, basis: "settlement",
    settledTime: s.settledTime,
  };
}

export function computeTotals(settled: SettledMarketPnl[], open: OpenPositionView[]): MyTradesTotals {
  const wins = settled.filter((s) => s.pnl > 0).length;
  const losses = settled.filter((s) => s.pnl < 0).length;
  const decided = wins + losses;
  const openCost = open.reduce((a, p) => a + (p.costBasis ?? 0), 0);
  const priced = open.filter((p) => p.marketValue != null);
  return {
    settledMarkets: settled.length,
    wins,
    losses,
    winRate: decided > 0 ? wins / decided : null,
    totalPnl: round(settled.reduce((a, s) => a + s.pnl, 0)),
    totalFees: round(settled.reduce((a, s) => a + s.fees, 0)),
    openPositions: open.length,
    openCost: round(openCost),
    openValue: priced.length === open.length && open.length > 0 ? round(priced.reduce((a, p) => a + (p.marketValue ?? 0), 0)) : open.length === 0 ? 0 : null,
    unrealizedPnl: priced.length > 0 ? round(priced.reduce((a, p) => a + (p.unrealizedPnl ?? 0), 0)) : null,
  };
}
