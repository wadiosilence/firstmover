import { describe, expect, it } from "vitest";
import { findExclusion, isExcludedTicker } from "../exclusions";
import { classifySeries } from "../classify";

describe("findExclusion", () => {
  it.each([
    ["Will Zapier announce layoffs?", "Zapier"],
    ["n8n raises Series C", "n8n"],
    ["Composio acquisition", "Composio"],
    ["Will Workato IPO in 2027?", "Workato"],
    ["Will Make.com be acquired?", "Make"],
    ["Make automation platform pricing change", "Make"],
    ["Anthropic CEO change", "Anthropic"],
    ["Claude Model Release", "Claude"],
    ["OpenAI hires another CEO", "OpenAI"],
    ["ChatGPT-5 revealed", "OpenAI"],
    ["Will GPT-6 top the leaderboard?", "OpenAI"],
    ["Which AI agents will launch on the App Store?", "AI agent / automation platform"],
    ["Top workflow automation platform by revenue", "AI agent / automation platform"],
  ])("excludes %s", (text, rule) => {
    expect(findExclusion(text)).toBe(rule);
  });

  it.each([
    "What will Walmart say during their earnings call?",
    "Will Apple make a foldable iPhone?",
    "Make America Great Again said during the speech",
    "Will Powell say 'make'?",
    "Top model on LMArena in January",
    "Will Tim Cook leave Apple?",
    "Claudette Colvin documentary release", // "Claude" only as a whole word
  ])("keeps %s", (text) => {
    expect(findExclusion(text)).toBeNull();
  });

  it("checks every piece of text it's given", () => {
    expect(findExclusion("Top AI model this month", "Claude")).toBe("Claude");
  });
});

describe("isExcludedTicker", () => {
  it("catches excluded subjects in the series part of the ticker", () => {
    expect(isExcludedTicker("KXCLAUDE-26DEC")).toBe(true);
    expect(isExcludedTicker("OPENAICEOCHANGE")).toBe(true);
    expect(isExcludedTicker("KXCEOANTHROPIC-27")).toBe(true);
    expect(isExcludedTicker("KXGPTFEES")).toBe(true);
    expect(isExcludedTicker("KXOAIMSFT")).toBe(true);
    expect(isExcludedTicker("KXEARNINGSMENTIONWMT-27FEB18-TARI")).toBe(false);
  });
});

describe("classifySeries", () => {
  it("keeps company mention series and Fed press conferences", () => {
    expect(classifySeries({ ticker: "KXEARNINGSMENTIONWMT", title: "Walmart earnings", category: "Mentions", tags: ["Earnings"] })).toBe("mentions");
    expect(classifySeries({ ticker: "KXFEDMENTION", title: "Fed mention", category: "Mentions", tags: ["Politicians"] })).toBe("mentions");
  });

  it("skips politics, sports and untagged celebrity mention series", () => {
    expect(classifySeries({ ticker: "KXTRUMPSAY", title: "What will trump say", category: "Mentions", tags: ["Trump", "Politicians"] })).toBeNull();
    expect(classifySeries({ ticker: "KXNFLMENTION", title: "NFL", category: "Mentions", tags: ["Sports"] })).toBeNull();
    expect(classifySeries({ ticker: "KXHARTMENTION", title: "Kevin Hart", category: "Mentions", tags: [] })).toBeNull();
    expect(classifySeries({ ticker: "KXCPI", title: "CPI", category: "Economics", tags: [] })).toBeNull();
  });

  it("sorts launches/rankings and company news", () => {
    expect(classifySeries({ ticker: "KXSTARSHIP", title: "Starship time", category: "Science and Technology", tags: ["Product launches"] })).toBe("launch");
    expect(classifySeries({ ticker: "KXTOPMODEL", title: "Top model", category: "Science and Technology", tags: ["AI"] })).toBe("launch");
    expect(classifySeries({ ticker: "KXAPPSTOREMACAPP", title: "Mac App of the Year", category: "Entertainment" })).toBe("launch");
    expect(classifySeries({ ticker: "KXCEODAL", title: "Delta Air Lines CEO leaving", category: "Financials", tags: ["Leadership", "CEOs"] })).toBe("news");
    expect(classifySeries({ ticker: "KXACQANNOUNCESBUX", title: "Starbucks Acquisition", category: "Financials", tags: ["M&A"] })).toBe("news");
  });

  it("skips excluded subjects, combo markets and KPI number series", () => {
    expect(classifySeries({ ticker: "KXCLAUDE", title: "Claude Model Release", category: "Science and Technology", tags: ["Product launches"] })).toBeNull();
    expect(classifySeries({ ticker: "OPENAICEOCHANGE", title: "OpenAI hires another CEO", category: "Companies", tags: ["CEOs"] })).toBeNull();
    expect(classifySeries({ ticker: "KXMVESPORTS", title: "Combo", category: "Companies", tags: ["CEOs"] })).toBeNull();
    expect(classifySeries({ ticker: "KXHDREV", title: "Home Depot total revenue", category: "Financials", tags: ["Company news", "KPIs"] })).toBeNull();
  });
});
