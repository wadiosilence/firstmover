import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));
import { mapFill, mapSettlement, toMinTs } from "../../services/kalshiSync";
import { computeSettledPnl, computeTotals, type SettlementLite } from "@shared/myTrades";

const settle = (o: Partial<SettlementLite>): SettlementLite => ({
  ticker: "T", eventTicker: "E", marketResult: "yes", side: "yes", count: 10,
  yesCount: 10, yesTotalCost: 4, noCount: 0, noTotalCost: 0, revenue: 10, fee: 0.1, settledTime: "2026-12-01T00:00:00Z", ...o,
});
const fill = (side: "yes" | "no", count: number, price: number, fee = 0) => ({ ticker: "T", side, count, price, fee, createdTime: "2026-11-01T00:00:00Z" });

describe("mapFill", () => {
  it("uses outcome_side and that side's dollar price", () => {
    const r = mapFill({ fill_id: "f1", order_id: "o", ticker: "T", outcome_side: "no", count_fp: "5.00", yes_price_dollars: "0.3500", no_price_dollars: "0.6500", fee_cost: "0.07", created_time: "2026-12-01T00:00:00Z" });
    expect(r).toMatchObject({ fillId: "f1", side: "no", count: 5, price: 0.65, fee: 0.07 });
  });
  it("falls back to legacy side/action (sell yes = no exposure)", () => {
    const r = mapFill({ fill_id: "f2", order_id: "o", ticker: "T", side: "yes", action: "sell", count_fp: "1", yes_price_dollars: "0.60", no_price_dollars: "0.40", created_time: "2026-12-01T00:00:00Z" });
    expect(r).toMatchObject({ side: "no", price: 0.4, action: "sell" });
  });
  it("skips fills missing an id", () => {
    expect(mapFill({ order_id: "o", ticker: "T", outcome_side: "yes", count_fp: "1", yes_price_dollars: "0.5" } as never)).toBeNull();
  });
});

describe("mapSettlement", () => {
  it("converts revenue cents to dollars and picks the held side", () => {
    const r = mapSettlement({ ticker: "T", event_ticker: "E", market_result: "no", yes_count_fp: "0.00", yes_total_cost_dollars: "0", no_count_fp: "20.00", no_total_cost_dollars: "12.40", revenue: 2000, settled_time: "2026-12-01T00:00:00Z", fee_cost: "0.30" });
    expect(r).toMatchObject({ side: "no", count: 20, revenue: 20, noTotalCost: 12.4, fee: 0.3 });
  });
});

describe("computeSettledPnl", () => {
  it("held to settlement and won", () => {
    const p = computeSettledPnl(settle({}), [fill("yes", 10, 0.4, 0.1)]);
    expect(p).toMatchObject({ basis: "fills", avgCost: 0.4, cost: 4, payout: 10, pnl: 5.9, won: true });
  });
  it("counts netted YES/NO pairs as $1 each (traded out before settlement)", () => {
    // buy 10 yes @0.40, then sell them @0.60 (= no @0.40): +$2 before fees
    const p = computeSettledPnl(settle({ revenue: 0, count: 0, yesCount: 0, yesTotalCost: 0 }), [fill("yes", 10, 0.4), fill("no", 10, 0.4)]);
    expect(p.pnl).toBeCloseTo(2);
  });
  it("uses Kalshi's totals when no fills are on record", () => {
    const p = computeSettledPnl(settle({ marketResult: "no", revenue: 0 }), []);
    expect(p).toMatchObject({ basis: "settlement", pnl: -4.1, won: false, avgCost: 0.4 });
  });
  it("totals win rate and P&L", () => {
    const a = computeSettledPnl(settle({}), [fill("yes", 10, 0.4)]);
    const b = computeSettledPnl(settle({ ticker: "U", revenue: 0 }), []);
    const t = computeTotals([a, b], []);
    expect(t.wins).toBe(1);
    expect(t.losses).toBe(1);
    expect(t.winRate).toBe(0.5);
    expect(t.totalPnl).toBeCloseTo(6 - 4.1);
  });
});

describe("toMinTs", () => {
  it("starts 3 days before the newest row", () => {
    expect(toMinTs("2026-12-10T00:00:00Z")).toBe(Date.parse("2026-12-07T00:00:00Z") / 1000);
    expect(toMinTs(null)).toBeUndefined();
  });
});
