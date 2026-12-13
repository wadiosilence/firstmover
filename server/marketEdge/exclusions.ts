/**
 * @file server/marketEdge/exclusions.ts
 * @description Exclusion list for Market Edge. Any event or market whose text
 * mentions one of these companies, products or categories is dropped.
 *
 * "Make" is only matched as the automation company (Make.com, Integromat,
 * "Make" next to automation words), never as the everyday verb.
 */

interface ExclusionRule {
  name: string;
  pattern: RegExp;
}

export const EXCLUSION_RULES: ExclusionRule[] = [
  { name: "Zapier", pattern: /\bzapier\b/i },
  { name: "n8n", pattern: /\bn8n\b/i },
  { name: "Composio", pattern: /\bcomposio\b/i },
  { name: "Workato", pattern: /\bworkato\b/i },
  {
    name: "Make",
    pattern:
      /\b[Mm][Aa][Kk][Ee]\.com\b|\b[Ii]ntegromat\b|\bMake(?:'s)?\s+(?:automation|scenarios?|platform|workflows?|\(formerly)|\b(?:automation (?:platform|company|tool|startup)|platform)\s+Make\b/,
  },
  { name: "Anthropic", pattern: /\banthropic\b|\bdario amodei\b/i },
  { name: "Claude", pattern: /\bclaude\b/i },
  { name: "OpenAI", pattern: /\bopen ?ai\b|\bchat ?gpt\b|\bgpt-?\d|\bsam altman\b|\baltman\b/i },
  {
    name: "AI agent / automation platform",
    pattern:
      /\bai agents?\b|\bagentic\b|\bagent platforms?\b|\b(?:workflow |business |no-code |low-code )?automation platforms?\b|\bworkflow automation\b|\bipaas\b/i,
  },
];

/** Ticker fragments that always mean an excluded subject. */
const EXCLUDED_TICKER_FRAGMENTS = ["ZAPIER", "CLAUDE", "OPENAI", "ANTHROPIC", "OAI", "CHATGPT", "GPT"];

/**
 * Returns the name of the first exclusion rule the text hits, or null.
 * Pass every piece of text you have (titles, subtitles, option names).
 */
export function findExclusion(...texts: Array<string | null | undefined>): string | null {
  const joined = texts.filter(Boolean).join(" \n ");
  for (const rule of EXCLUSION_RULES) {
    if (rule.pattern.test(joined)) return rule.name;
  }
  return null;
}

export function isExcludedTicker(ticker: string | null | undefined): boolean {
  if (!ticker) return false;
  const t = ticker.toUpperCase();
  // Match only within the series part (before the first dash) to avoid
  // random strike suffixes like "-GPTX" colliding.
  const series = t.split("-")[0];
  return EXCLUDED_TICKER_FRAGMENTS.some((f) =>
    f === "GPT" || f === "OAI" ? new RegExp(`^KX${f}|${f}$`).test(series) : series.includes(f),
  );
}
