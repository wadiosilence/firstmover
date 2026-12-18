import { describe, expect, it } from "vitest";
import {
  buildScorecard,
  calibration,
  gradeCells,
  gradePick,
  matchTrade,
  parseChance,
  parsePickDate,
  parsePickRow,
  parsePrice,
  pickId,
  summarize,
  type ScoredPick,
} from "@shared/picks";

describe("parsing sheet cells", () => {
  it("reads prices in cents or dollars", () => {
    expect(parsePrice("37")).toBe(0.37);
    expect(parsePrice("37¢")).toBe(0.37);
    expect(parsePrice("$0.37")).toBe(0.37);
    expect(parsePrice(0.37)).toBe(0.37);
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("100")).toBeNull(); // a sure thing isn't a price
  });
  it("reads chances as percent or fraction", () => {
    expect(parseChance("70%")).toBe(0.7);
    expect(parseChance("~70")).toBe(0.7);
    expect(parseChance(0.82)).toBe(0.82);
    expect(parseChance("abc")).toBeNull();
  });
  it("reads dates in several shapes", () => {
    expect(parsePickDate("2026-12-17")).toBe("2026-12-17");
    expect(parsePickDate("12/7/2026")).toBe("2026-12-07");
    expect(parsePickDate(46373)).toBe("2026-12-17"); // Sheets serial
    expect(parsePickDate("yesterday")).toBeNull();
  });
  it("parses a full row and rejects bad ones", () => {
    const r = parsePickRow(["2026-12-17", "kxearningsmentionmu-26dec17-buyb", "Micron says Buyback", "Mentions", "No", "60", "59", "75%", "said repurchase"]);
    expect(r).toEqual({
      ok: true,
      pick: { pickDate: "2026-12-17", ticker: "KXEARNINGSMENTIONMU-26DEC17-BUYB", market: "Micron says Buyback", group: "mentions", lean: "no", price: 0.6, limit: 0.59, estChance: 0.75, why: "said repurchase" },
    });
    expect(parsePickRow(["", "", ""])).toEqual({ ok: false, reason: "blank" });
    expect(parsePickRow(["2026-12-17", "T-1", "x", "", "maybe"])).toEqual({ ok: false, reason: "bad lean" });
    expect(parsePickRow(["2026-12-17", "has space", "x", "", "yes"])).toEqual({ ok: false, reason: "bad ticker" });
  });
});

describe("gradePick", () => {
  const pick = { lean: "no" as const, price: 0.6, limit: 0.59 };
  it("stays open until the market is final", () => {
    expect(gradePick(pick, { status: "active", result: "" }).status).toBe("open");
    expect(gradePick(pick, null).status).toBe("open");
  });
  it("wins when the lean matches, paying 1 - limit", () => {
    const g = gradePick(pick, { status: "finalized", result: "no", settlement_ts: "2026-12-18T01:34:43Z" });
    expect(g).toMatchObject({ status: "won", result: "no", pnlAtLimit: 0.41, settledAt: "2026-12-18T01:34:43Z" });
  });
  it("loses the limit when wrong", () => {
    expect(gradePick(pick, { status: "finalized", result: "yes" })).toMatchObject({ status: "lost", pnlAtLimit: -0.59 });
  });
  it("uses the price when there is no limit", () => {
    expect(gradePick({ lean: "yes", price: 0.37, limit: null }, { status: "settled", result: "yes" }).pnlAtLimit).toBe(0.63);
  });
  it("voids a final market with no yes/no result", () => {
    expect(gradePick(pick, { status: "finalized", result: "" }).status).toBe("void");
  });
});

const sp = (o: Partial<ScoredPick>): ScoredPick => {
  const base = {
    pickDate: "2026-12-17", ticker: "T", market: "m", group: "mentions" as const, lean: "yes" as const,
    price: 0.6, limit: 0.6, estChance: 0.7, why: null,
    status: "won" as const, result: "yes" as const, settledAt: null, closeTime: null, pnlAtLimit: 0.4, trade: null,
  };
  const p = { ...base, ...o } as ScoredPick;
  return { ...p, id: o.id ?? pickId(p) };
};

describe("scorecard math", () => {
  const picks = [
    sp({ ticker: "A", status: "won", pnlAtLimit: 0.4, estChance: 0.7, price: 0.6, limit: 0.6 }),
    sp({ ticker: "B", status: "lost", pnlAtLimit: -0.6, estChance: 0.8, price: 0.6, limit: 0.6 }),
    sp({ ticker: "C", status: "won", pnlAtLimit: 0.8, estChance: 0.5, price: 0.2, limit: 0.2, group: "news" }),
    sp({ ticker: "D", status: "open", pnlAtLimit: null, result: null }),
    sp({ ticker: "E", status: "void", pnlAtLimit: null, result: "void" }),
  ];
  it("summarizes record, edge vs market, P&L and Brier", () => {
    const s = summarize(picks);
    expect(s).toMatchObject({ picks: 5, settled: 3, open: 1, void: 1, wins: 2, losses: 1 });
    expect(s.winRate).toBeCloseTo(2 / 3, 4);
    expect(s.avgPrice).toBeCloseTo(1.4 / 3, 4);
    expect(s.edgeVsMarket).toBeCloseTo(2 / 3 - 1.4 / 3, 3);
    expect(s.pnlAtLimit).toBeCloseTo(0.6, 6);
    expect(s.roi).toBeCloseTo(0.6 / 1.4, 4);
    // ours: (0.7-1)^2 + (0.8-0)^2 + (0.5-1)^2 = 0.09 + 0.64 + 0.25
    expect(s.brier).toBeCloseTo(0.98 / 3, 4);
    // market: (0.6-1)^2 + (0.6-0)^2 + (0.2-1)^2 = 0.16 + 0.36 + 0.64
    expect(s.marketBrier).toBeCloseTo(1.16 / 3, 4);
  });
  it("buckets calibration by our estimated chance", () => {
    const c = calibration(picks);
    expect(c.find((b) => b.label === "70-79%")).toMatchObject({ picks: 1, wins: 1, winRate: 1 });
    expect(c.find((b) => b.label === "80-89%")).toMatchObject({ picks: 1, wins: 0, winRate: 0 });
    expect(c.find((b) => b.label === "Under 60%")).toMatchObject({ picks: 1, wins: 1 });
  });
  it("counts your P&L once per market even if it was picked twice", () => {
    const t = { contracts: 1, avgPrice: 0.5, pnl: 5 };
    const card = buildScorecard([sp({ ticker: "M", pickDate: "2026-12-14", trade: t }), sp({ ticker: "M", pickDate: "2026-12-15", trade: t })], { lastRunAt: null, lastError: null, sheetConfigured: false, skippedRows: 0 });
    expect(card.traded.pnl).toBe(5);
  });
  it("splits by group and sorts newest first", () => {
    const card = buildScorecard([...picks, sp({ ticker: "Z", pickDate: "2026-12-18" })], { lastRunAt: null, lastError: null, sheetConfigured: false, skippedRows: 0 });
    expect(card.byGroup.find((g) => g.group === "news")!.summary.wins).toBe(1);
    expect(card.picks[0].ticker).toBe("Z");
  });
});

describe("matching your trades", () => {
  const fills = [
    { ticker: "T", side: "yes" as const, count: 10, price: 0.4, createdTime: "2026-12-17T15:00:00Z" },
    { ticker: "T", side: "yes" as const, count: 10, price: 0.5, createdTime: "2026-12-17T16:00:00Z" },
    { ticker: "T", side: "no" as const, count: 5, price: 0.5, createdTime: "2026-12-17T16:00:00Z" }, // other side
    { ticker: "T", side: "yes" as const, count: 3, price: 0.3, createdTime: "2026-12-16T12:00:00Z" }, // before the pick
  ];
  it("counts lean-side buys on or after the pick date, with your settled P&L", () => {
    expect(matchTrade({ pickDate: "2026-12-17", ticker: "T", lean: "yes" }, fills, new Map([["T", 9.5]]))).toEqual({ contracts: 20, avgPrice: 0.45, pnl: 9.5 });
  });
  it("uses the Eastern date (a 1am UTC fill is the day before in ET)", () => {
    const late = [{ ticker: "T", side: "yes" as const, count: 1, price: 0.5, createdTime: "2026-12-18T01:00:00Z" }];
    expect(matchTrade({ pickDate: "2026-12-18", ticker: "T", lean: "yes" }, late, new Map())).toBeNull();
  });
  it("stops at the next pick of the same market", () => {
    expect(matchTrade({ pickDate: "2026-12-16", ticker: "T", lean: "yes" }, fills, new Map(), "2026-12-17")).toEqual({ contracts: 3, avgPrice: 0.3, pnl: null });
    expect(matchTrade({ pickDate: "2026-12-17", ticker: "T", lean: "yes" }, fills, new Map(), "2026-12-17")).toBeNull();
  });
  it("returns null when you didn't trade it", () => {
    expect(matchTrade({ pickDate: "2026-12-17", ticker: "X", lean: "yes" }, fills, new Map())).toBeNull();
  });
});

describe("gradeCells", () => {
  it("writes the grader's 8 columns", () => {
    const cells = gradeCells(sp({ status: "lost", result: "yes", lean: "no", pnlAtLimit: -0.59, settledAt: "2026-12-18T01:34:43Z", trade: { contracts: 5, avgPrice: 0.58, pnl: -2.9 } }), "2026-12-18 13:00 UTC");
    expect(cells).toEqual(["Lost", "YES", "No", -59, "2026-12-18", "5 @ 58¢", -2.9, "2026-12-18 13:00 UTC"]);
  });
});
