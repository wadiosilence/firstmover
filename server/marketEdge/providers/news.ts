/**
 * @file server/marketEdge/providers/news.ts
 * @description News search behind a small interface. Phase 1 uses Google
 * News RSS (no key needed). Results are cached in memory for 2 hours.
 */

import type { NewsItem } from "@shared/marketEdge";

export interface NewsProvider {
  readonly name: string;
  search(query: string, limit?: number): Promise<NewsItem[]>;
}

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
}

function tag(xml: string, name: string): string | null {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decodeEntities(m[1]).trim() : null;
}

/** Parses RSS <item>s, newest first. */
export function parseRss(xml: string): NewsItem[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  return items
    .map((it) => ({
      title: tag(it, "title") ?? "",
      url: tag(it, "link") ?? "",
      source: tag(it, "source"),
      publishedAt: (() => {
        const d = tag(it, "pubDate");
        const t = d ? Date.parse(d) : NaN;
        return Number.isNaN(t) ? null : new Date(t).toISOString();
      })(),
    }))
    .filter((i) => i.title && i.url)
    .sort((a, b) => Date.parse(b.publishedAt ?? "0") - Date.parse(a.publishedAt ?? "0"));
}

export class GoogleNewsRssProvider implements NewsProvider {
  readonly name = "Google News";
  private cache = new Map<string, { at: number; items: NewsItem[] }>();
  constructor(private ttlMs = 2 * 60 * 60 * 1000) {}

  async search(query: string, limit = 3): Promise<NewsItem[]> {
    const key = query.toLowerCase().trim();
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < this.ttlMs) return hit.items.slice(0, limit);

    const url = `https://news.google.com/rss/search?${new URLSearchParams({ q: query, hl: "en-US", gl: "US", ceid: "US:en" })}`;
    const res = await fetch(url, { headers: { "User-Agent": "FirstMover/1.0 (news lookup)" } });
    if (!res.ok) throw new Error(`News search failed: HTTP ${res.status}`);
    const items = parseRss(await res.text());
    this.cache.set(key, { at: Date.now(), items });
    return items.slice(0, limit);
  }
}

export const newsProvider: NewsProvider = new GoogleNewsRssProvider();
