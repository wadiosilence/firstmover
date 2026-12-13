import { describe, expect, it } from "vitest";
import { computeEdge, computeFlags, usableAsk, weightedBaseRate } from "../baseRate";
import { observationsFromSettled, sameWord, type SettledRow } from "../providers/history";

const obs = (hits: boolean[]) =>
  hits.map((hit, i) => ({ hit, date: new Date(Date.UTC(2026, i, 1)).toISOString() }));

describe("weightedBaseRate", () => {
  it("returns null with no history", () => {
    expect(weightedBaseRate([])).toBeNull();
  });

  it("counts the last two events double", () => {
    // oldest -> newest: miss, miss, miss, hit, hit => (0+0+0+2+2)/(1+1+1+2+2) = 4/7
    expect(weightedBaseRate(obs([false, false, false, true, true]))).toBeCloseTo(4 / 7, 10);
    // hits only in old events: (1+1+0+0)/(1+1+2+2) = 2/6
    expect(weightedBaseRate(obs([true, true, false, false]))).toBeCloseTo(2 / 6, 10);
  });

  it("sorts by date before weighting", () => {
    const shuffled = obs([false, false, false, true, true]).reverse();
    expect(weightedBaseRate(shuffled)).toBeCloseTo(4 / 7, 10);
  });

  it("with one or two events every event is double, so it's a plain share", () => {
    expect(weightedBaseRate(obs([true]))).toBe(1);
    expect(weightedBaseRate(obs([true, false]))).toBe(0.5);
  });
});

describe("computeEdge", () => {
  it("leans YES when the base rate beats the YES ask", () => {
    expect(computeEdge(0.8, 0.6, 0.45)).toEqual({ edge: 0.2, lean: "YES" });
  });

  it("leans NO when 1 - base rate beats the NO ask", () => {
    // YES edge = 0.2 - 0.3 = -0.1; NO edge = 0.8 - 0.72 = 0.08
    expect(computeEdge(0.2, 0.3, 0.72)).toEqual({ edge: 0.08, lean: "NO" });
  });

  it("picks the less-bad side when both are negative", () => {
    expect(computeEdge(0.5, 0.55, 0.52)).toEqual({ edge: -0.02, lean: "NO" });
  });

  it("ignores sides with no offer (ask 0 or 1)", () => {
    expect(computeEdge(0.9, 1, 0.2)).toEqual({ edge: -0.1, lean: "NO" });
    expect(computeEdge(0.9, 0, 0)).toEqual({ edge: null, lean: null });
    expect(computeEdge(null, 0.5, 0.5)).toEqual({ edge: null, lean: null });
  });

  it("treats 0 and 1 asks as unusable", () => {
    expect(usableAsk(0)).toBeNull();
    expect(usableAsk(1)).toBeNull();
    expect(usableAsk(0.37)).toBe(0.37);
  });
});

describe("computeFlags", () => {
  const base = { group: "mentions" as const, yesBid: 0.4, yesAsk: 0.42, noAsk: 0.6, priceChange24h: 0, volume24h: 1000 };

  it("flags thin data under 4 past events and no history at 0", () => {
    expect(computeFlags({ ...base, pastEventCount: 3 })).toContain("thin_data");
    expect(computeFlags({ ...base, pastEventCount: 4 })).not.toContain("thin_data");
    expect(computeFlags({ ...base, pastEventCount: 0 })).toEqual(["no_history"]);
  });

  it("flags spreads over 5 cents, not at exactly 5", () => {
    expect(computeFlags({ ...base, pastEventCount: 6, yesBid: 0.4, yesAsk: 0.46 })).toContain("wide_spread");
    expect(computeFlags({ ...base, pastEventCount: 6, yesBid: 0.4, yesAsk: 0.45 })).not.toContain("wide_spread");
  });

  it("flags big moves on little volume", () => {
    const f = computeFlags({ ...base, group: "news", pastEventCount: 0, priceChange24h: -0.15, volume24h: 40 });
    expect(f).toContain("big_move_low_volume");
    expect(f).not.toContain("no_history");
    expect(computeFlags({ ...base, group: "news", pastEventCount: 0, priceChange24h: 0.15, volume24h: 5000 })).not.toContain(
      "big_move_low_volume",
    );
  });
});

describe("history from Kalshi settlements", () => {
  const row = (event: string, word: string, result: "yes" | "no", month: number): SettledRow => ({
    ticker: `${event}-${word}`,
    seriesTicker: "KXEARNINGSMENTIONWMT",
    eventTicker: event,
    word,
    result,
    closeTime: new Date(Date.UTC(2026, month, 1)).toISOString(),
    title: null,
  });

  it("matches the same word across events, case- and spacing-insensitive", () => {
    expect(sameWord("Tariff", "tariff ")).toBe(true);
    expect(sameWord("Rollback / Roll Back", "Roll Back")).toBe(true);
    expect(sameWord("Tariff (3+ times)", "Tariff")).toBe(false);
  });

  it("builds one observation per past event, oldest first, skipping the current event", () => {
    const rows = [
      row("E3", "Tariff", "yes", 8),
      row("E1", "Tariff", "no", 2),
      row("E2", "tariff", "yes", 5),
      row("E2", "Sparky", "yes", 5),
      row("NOW", "Tariff", "no", 11),
    ];
    const o = observationsFromSettled(rows, "Tariff", "NOW");
    expect(o.map((x) => [x.eventTicker, x.hit])).toEqual([
      ["E1", false],
      ["E2", true],
      ["E3", true],
    ]);
    // E1 weight 1 (miss), E2 + E3 weight 2 (hits) => 4/5
    expect(weightedBaseRate(o)).toBeCloseTo(0.8, 10);
  });
});
