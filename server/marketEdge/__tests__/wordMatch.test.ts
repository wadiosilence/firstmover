import { describe, expect, it } from "vitest";
import { countMentions, parseMentionRules, wordAlternatives, type MentionRules } from "../wordMatch";

// Real rules text from a Kalshi earnings mention market (Walmart, Dec 2026).
const WALMART_RULES = `If Tariff is said by any Walmart Inc. representative (including the operator of the call) during the next Walmart Inc. live earnings call or official broadcast (including the Q+A), then the market resolves to Yes.
How this is resolved
Video of Walmart Inc. earnings call.

Payout criteria
The exact phrase/word, or a plural or possessive form of the phrase/word.

Doesn't count for payout
Grammatical/tense inflections.`;

const STRICT: MentionRules = { allowPlural: false, allowPossessive: false, minCount: 1, section: "any" };

describe("parseMentionRules", () => {
  it("reads plural + possessive from Kalshi's payout criteria", () => {
    const r = parseMentionRules(WALMART_RULES);
    expect(r).toEqual({ allowPlural: true, allowPossessive: true, minCount: 1, section: "any" });
  });

  it("does not grant forms listed under 'Doesn't count for payout'", () => {
    const r = parseMentionRules(`Payout criteria\nThe exact phrase/word.\n\nDoesn't count for payout\nPlural or possessive forms. Grammatical/tense inflections.`);
    expect(r.allowPlural).toBe(false);
    expect(r.allowPossessive).toBe(false);
  });

  it("reads a required count from the rules or the strike label", () => {
    expect(parseMentionRules("If Tariff is said at least 3 times during the call").minCount).toBe(3);
    expect(parseMentionRules("", "Tariff (5+ times)").minCount).toBe(5);
    expect(parseMentionRules("", "Tariff 10+ times").minCount).toBe(10);
  });

  it("reads which part of the call counts", () => {
    expect(parseMentionRules("said during the prepared remarks, excluding the Q&A").section).toBe("prepared");
    expect(parseMentionRules("said only during the Q&A portion of the call").section).toBe("qa");
    expect(parseMentionRules(WALMART_RULES).section).toBe("any");
  });
});

describe("wordAlternatives", () => {
  it("splits slash alternatives and drops count annotations", () => {
    expect(wordAlternatives("Rollback / Roll Back")).toEqual(["Rollback", "Roll Back"]);
    expect(wordAlternatives("SNAP / Food Stamp")).toEqual(["SNAP", "Food Stamp"]);
    expect(wordAlternatives("Tariff (3+ times)")).toEqual(["Tariff"]);
  });
});

describe("countMentions", () => {
  const rules = parseMentionRules(WALMART_RULES);

  it("counts exact, plural and possessive forms when allowed", () => {
    const t = "Tariff costs rose. Tariffs are a headwind. The tariff's impact and the TARIFF.";
    expect(countMentions(t, "Tariff", rules).count).toBe(4);
  });

  it("ignores plurals and possessives when the rules don't allow them", () => {
    const t = "Tariff costs rose. Tariffs are a headwind. The tariff's impact.";
    expect(countMentions(t, "Tariff", STRICT).count).toBe(1);
  });

  it("never counts tense inflections or longer words", () => {
    const t = "Goods were tariffed. We are tariffing less. Tariffication is a word.";
    expect(countMentions(t, "Tariff", rules).count).toBe(0);
  });

  it("handles -y plurals", () => {
    const t = "Our company grew. Two companies merged. The company's plan.";
    expect(countMentions(t, "Company", rules).count).toBe(3);
    expect(countMentions(t, "Company", STRICT).count).toBe(1);
  });

  it("matches multi-word phrases across spaces and hyphens", () => {
    const t = "Upper income shoppers and upper-income households. Upper incomes too.";
    expect(countMentions(t, "Upper Income", rules).count).toBe(3);
    expect(countMentions(t, "Upper Income", STRICT).count).toBe(2);
  });

  it("counts any slash alternative", () => {
    const t = "We had a rollback event, then another roll back.";
    expect(countMentions(t, "Rollback / Roll Back", rules).count).toBe(2);
  });

  it("respects a required count", () => {
    const t = "AI here, AI there, AI everywhere.";
    expect(countMentions(t, "AI", { ...STRICT, minCount: 3 }).hit).toBe(true);
    expect(countMentions(t, "AI", { ...STRICT, minCount: 4 }).hit).toBe(false);
  });

  it("only looks at the section the rules allow", () => {
    const t = { prepared: "We see strong demand.", qa: "Analyst: what about tariffs? CEO: tariffs are fine." };
    expect(countMentions(t, "Tariff", { ...rules, section: "prepared" }).count).toBe(0);
    expect(countMentions(t, "Tariff", { ...rules, section: "qa" }).count).toBe(2);
    expect(countMentions(t, "Tariff", { ...rules, section: "any" }).count).toBe(2);
  });

  it("returns snippets around matches", () => {
    const r = countMentions("Revenue grew. Tariff pressure eased in the quarter.", "Tariff", rules);
    expect(r.snippets[0]).toContain("Tariff pressure");
  });
});
