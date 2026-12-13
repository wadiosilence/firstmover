/**
 * @file server/marketEdge/wordMatch.ts
 * @description Counts how often a mention-market word appears in a transcript,
 * following the market's own rules text:
 * - plural and possessive forms count only when the rules say so
 * - grammatical/tense inflections ("tariffed", "tariffing") never count
 * - a required count ("3+ times", "at least 3 times")
 * - which part of the call counts: whole call, prepared remarks only, or Q&A only
 * - "A / B" options: any listed alternative counts
 */

export type TranscriptSection = "any" | "prepared" | "qa";

export interface MentionRules {
  allowPlural: boolean;
  allowPossessive: boolean;
  minCount: number;
  section: TranscriptSection;
}

export interface Transcript {
  prepared: string;
  qa: string;
}

export const DEFAULT_RULES: MentionRules = {
  allowPlural: false,
  allowPossessive: false,
  minCount: 1,
  section: "any",
};

/** Reads Kalshi's rules text (primary + secondary) and the strike label. */
export function parseMentionRules(rulesText: string, strikeLabel = ""): MentionRules {
  const text = rulesText.replace(/\s+/g, " ");
  const lower = text.toLowerCase();

  // Kalshi's secondary rules have a "Payout criteria" part and a
  // "Doesn't count for payout" part. Only the first one grants forms.
  const [counts] = lower.split(/doesn'?t count for payout|does not count for payout/);
  const denies = (form: string) =>
    new RegExp(`${form}s?(?: forms?)? (?:do(?:es)? not|don't|doesn't|will not|won't) count`).test(lower);
  const allowPlural = /\bplural/.test(counts) && !denies("plural");
  const allowPossessive = /\bpossessive/.test(counts) && !denies("possessive");

  let minCount = 1;
  const countSources = `${strikeLabel} ${text}`;
  const m =
    countSources.match(/(\d+)\s*\+\s*times/i) ||
    countSources.match(/at least (\d+) times/i) ||
    countSources.match(/(\d+) or more times/i) ||
    countSources.match(/\((\d+)\+\)/);
  if (m) minCount = Math.max(1, parseInt(m[1], 10));

  let section: TranscriptSection = "any";
  if (/(?:excluding|not including|does not include|outside of) (?:the )?q\s*(?:\+|&|and)\s*a/.test(lower) || /prepared remarks only|only (?:during|in) (?:the )?prepared remarks/.test(lower)) {
    section = "prepared";
  } else if (/only (?:during|in) (?:the )?q\s*(?:\+|&|and)\s*a|during the q\s*(?:\+|&|and)\s*a (?:portion|session) only/.test(lower)) {
    section = "qa";
  }

  return { allowPlural, allowPossessive, minCount, section };
}

/** Splits "Rollback / Roll Back" into its alternatives and strips "(3+ times)". */
export function wordAlternatives(word: string): string[] {
  return word
    .replace(/\(\s*\d+\s*\+?\s*(?:times)?\s*\)/gi, "")
    .replace(/\b\d+\s*\+\s*times\b/gi, "")
    .split(/\s+\/\s+|\s*\/\s*(?=[A-Za-z])/)
    .map((w) => w.trim())
    .filter(Boolean);
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pluralForms(lastWord: string): string[] {
  const w = lastWord;
  const forms = [`${w}s`, `${w}es`];
  if (/[^aeiou]y$/i.test(w)) forms.push(`${w.slice(0, -1)}ies`);
  return forms;
}

/** Builds one regex that matches a phrase plus the forms the rules allow. */
export function buildMatcher(phrase: string, rules: MentionRules): RegExp {
  const parts = phrase.trim().split(/\s+/);
  const head = parts.slice(0, -1).map(escapeRegex).join("[\\s-]+");
  const last = parts[parts.length - 1];

  const lastForms = new Set<string>([escapeRegex(last)]);
  if (rules.allowPlural) pluralForms(last).forEach((f) => lastForms.add(escapeRegex(f)));
  const base = Array.from(lastForms).sort((a, b) => b.length - a.length).join("|");

  // Possessive: word's / words'
  const possessive = rules.allowPossessive ? `(?:['’]s|['’])?` : "";
  const body = `${head ? head + "[\\s-]+" : ""}(?:${base})${possessive}`;
  // Word boundaries that treat letters/digits as word characters, apostrophe
  // handling is done by the optional possessive group above.
  return new RegExp(`(?<![A-Za-z0-9])${body}(?![A-Za-z0-9]|['’][A-Za-z](?![A-Za-z]))`, "gi");
}

function sectionText(t: Transcript, section: TranscriptSection): string {
  if (section === "prepared") return t.prepared;
  if (section === "qa") return t.qa;
  return `${t.prepared}\n${t.qa}`;
}

export interface MentionCount {
  count: number;
  hit: boolean;
  snippets: string[];
}

/** Counts mentions of a market word in a transcript under the market's rules. */
export function countMentions(
  transcript: Transcript | string,
  word: string,
  rules: MentionRules = DEFAULT_RULES,
  maxSnippets = 3,
): MentionCount {
  const t: Transcript = typeof transcript === "string" ? { prepared: transcript, qa: "" } : transcript;
  const text = sectionText(t, rules.section);
  let count = 0;
  const snippets: string[] = [];
  for (const alt of wordAlternatives(word)) {
    const re = buildMatcher(alt, rules);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      count++;
      if (snippets.length < maxSnippets) {
        const start = Math.max(0, m.index - 80);
        const end = Math.min(text.length, m.index + m[0].length + 80);
        snippets.push(`${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`);
      }
    }
  }
  return { count, hit: count >= rules.minCount, snippets };
}
