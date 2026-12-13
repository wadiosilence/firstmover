/**
 * @file client/src/pages/market-edge.tsx
 * @description Market Edge: Kalshi markets in the areas Wade knows (how
 * companies and leaders talk and launch things) where the evidence differs
 * most from the price.
 *
 * Tabs:
 * - Mention markets, sorted by edge (base rate vs the ask on the better side)
 * - Launches & rankings, sorted by 24h price move
 * - Company news, sorted by 24h price move
 * Click a row for past events (mentions) or recent news (others).
 */

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { formatDistanceToNow, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ExternalLink, RefreshCw, Search, Target, AlertTriangle } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import {
  EDGE_FLAG_LABELS,
  EDGE_GROUP_LABELS,
  type EdgeGroup,
  type EdgeRow,
  type EdgeScanStatus,
  type NewsItem,
  type PastEventObservation,
} from "@shared/marketEdge";

const PAGE_SIZE = 100;

function cents(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${Math.round(v * 100)}¢`;
}

function signedCents(v: number | null | undefined): string {
  if (v == null) return "—";
  const c = Math.round(v * 100);
  return `${c > 0 ? "+" : ""}${c}¢`;
}

function pct(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${Math.round(v * 100)}%`;
}

function compact(n: number): string {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function closeLabel(row: EdgeRow): string {
  if (!row.closeTime) return "—";
  const d = new Date(row.closeTime);
  return format(d, "MMM d, yyyy");
}

function daysLabel(days: number | null): string {
  if (days == null) return "";
  if (days < 0) return "past";
  if (days < 1) return "today";
  return `${Math.round(days)}d`;
}

/** Bars for past events, oldest to newest; the last two are counted double. */
function Sparkline({ events }: { events: PastEventObservation[] }) {
  if (events.length === 0) return <span className="text-xs text-muted-foreground">no history</span>;
  const shown = events.slice(-12);
  const maxCount = Math.max(1, ...shown.map((e) => e.count ?? (e.hit ? 1 : 0)));
  const w = 7;
  const gap = 2;
  const h = 20;
  return (
    <svg
      width={shown.length * (w + gap)}
      height={h}
      role="img"
      aria-label={`${shown.filter((e) => e.hit).length} of ${shown.length} past events hit`}
    >
      {shown.map((e, i) => {
        const value = e.count != null ? e.count / maxCount : e.hit ? 1 : 0;
        const bh = Math.max(3, value * h);
        const recent = i >= shown.length - 2;
        return (
          <rect
            key={e.eventTicker}
            x={i * (w + gap)}
            y={h - bh}
            width={w}
            height={bh}
            rx={1.5}
            className={cn(
              e.hit ? (recent ? "fill-chart-2" : "fill-chart-2/60") : recent ? "fill-muted-foreground/60" : "fill-muted-foreground/25",
            )}
          >
            <title>
              {`${e.date ? format(new Date(e.date), "MMM d, yyyy") : e.eventTicker}: ${e.hit ? "hit" : "miss"}${e.count != null ? ` (${e.count})` : ""}`}
            </title>
          </rect>
        );
      })}
    </svg>
  );
}

function Flags({ row }: { row: EdgeRow }) {
  if (row.flags.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {row.flags.map((f) => (
        <Badge
          key={f}
          variant="outline"
          className={cn(
            "text-[10px] px-1.5 py-0 font-normal whitespace-nowrap",
            f === "big_move_low_volume" && "border-amber-500/50 text-amber-600 dark:text-amber-400",
            f === "wide_spread" && "border-orange-500/40",
          )}
        >
          {EDGE_FLAG_LABELS[f]}
        </Badge>
      ))}
    </div>
  );
}

function BidAsk({ row }: { row: EdgeRow }) {
  return (
    <div className="font-mono text-xs leading-tight tabular-nums whitespace-nowrap">
      <div>
        <span className="text-muted-foreground">Y </span>
        {cents(row.yesBid)} / {cents(row.yesAsk)}
      </div>
      <div className="text-muted-foreground">
        N {cents(row.noBid)} / {cents(row.noAsk)}
      </div>
    </div>
  );
}

function MarketCell({ row }: { row: EdgeRow }) {
  return (
    <div className="min-w-0 max-w-[420px]">
      <div className="font-medium truncate" title={row.label}>
        {row.label}
      </div>
      <div className="text-xs text-muted-foreground truncate" title={row.eventTitle}>
        {row.eventTitle}
        {row.eventSubtitle ? ` · ${row.eventSubtitle}` : ""}
      </div>
    </div>
  );
}

function MentionTable({ rows, onSelect }: { rows: EdgeRow[]; onSelect: (r: EdgeRow) => void }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Word · event</TableHead>
          <TableHead>Event date</TableHead>
          <TableHead className="whitespace-nowrap">Bid / ask</TableHead>
          <TableHead className="text-right">Base rate</TableHead>
          <TableHead>Past events</TableHead>
          <TableHead className="text-right">Edge</TableHead>
          <TableHead>Lean</TableHead>
          <TableHead>Flags</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={row.marketTicker}
            className="cursor-pointer"
            onClick={() => onSelect(row)}
            data-testid={`row-edge-${row.marketTicker}`}
          >
            <TableCell>
              <MarketCell row={row} />
            </TableCell>
            <TableCell className="whitespace-nowrap text-xs">
              <div>{closeLabel(row)}</div>
              <div className="text-muted-foreground">{daysLabel(row.daysToClose)}</div>
            </TableCell>
            <TableCell>
              <BidAsk row={row} />
            </TableCell>
            <TableCell className="text-right font-mono tabular-nums">
              <div>{pct(row.baseRate)}</div>
              <div className="text-xs text-muted-foreground">n={row.pastEvents.length}</div>
            </TableCell>
            <TableCell>
              <Sparkline events={row.pastEvents} />
            </TableCell>
            <TableCell
              className={cn(
                "text-right font-mono tabular-nums font-semibold",
                row.edge != null && row.edge > 0 ? "text-chart-2" : "text-muted-foreground",
              )}
            >
              {signedCents(row.edge)}
            </TableCell>
            <TableCell>
              {row.lean ? (
                <Badge variant={row.lean === "YES" ? "default" : "secondary"} className="text-xs">
                  {row.lean}
                </Badge>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </TableCell>
            <TableCell>
              <Flags row={row} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function MoveTable({ rows, onSelect }: { rows: EdgeRow[]; onSelect: (r: EdgeRow) => void }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Market</TableHead>
          <TableHead>Closes</TableHead>
          <TableHead className="whitespace-nowrap">Bid / ask</TableHead>
          <TableHead className="text-right">Last</TableHead>
          <TableHead className="text-right">24h move</TableHead>
          <TableHead className="text-right">Volume 24h / total</TableHead>
          <TableHead>Lean</TableHead>
          <TableHead>Flags</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow
            key={row.marketTicker}
            className="cursor-pointer"
            onClick={() => onSelect(row)}
            data-testid={`row-edge-${row.marketTicker}`}
          >
            <TableCell>
              <MarketCell row={row} />
            </TableCell>
            <TableCell className="whitespace-nowrap text-xs">
              <div>{closeLabel(row)}</div>
              <div className="text-muted-foreground">{daysLabel(row.daysToClose)}</div>
            </TableCell>
            <TableCell>
              <BidAsk row={row} />
            </TableCell>
            <TableCell className="text-right font-mono tabular-nums">{cents(row.lastPrice)}</TableCell>
            <TableCell
              className={cn(
                "text-right font-mono tabular-nums font-semibold",
                row.priceChange24h == null || row.priceChange24h === 0
                  ? "text-muted-foreground"
                  : row.priceChange24h > 0
                    ? "text-chart-2"
                    : "text-destructive",
              )}
            >
              {signedCents(row.priceChange24h)}
            </TableCell>
            <TableCell className="text-right font-mono tabular-nums text-xs">
              {compact(row.volume24h)} / {compact(row.volume)}
            </TableCell>
            <TableCell>
              {row.lastPrice != null ? (
                <span className="text-xs text-muted-foreground">
                  {row.lastPrice >= 0.5 ? "YES" : "NO"} {pct(row.lastPrice >= 0.5 ? row.lastPrice : 1 - row.lastPrice)}
                </span>
              ) : (
                <span className="text-muted-foreground">—</span>
              )}
            </TableCell>
            <TableCell>
              <Flags row={row} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function NewsList({ query }: { query: string }) {
  const { data, isLoading, error } = useQuery<{ items: NewsItem[] }>({
    queryKey: [`/api/market-edge/news?q=${encodeURIComponent(query)}`],
    staleTime: 30 * 60 * 1000,
  });
  if (isLoading) return <Skeleton className="h-16 w-full" />;
  if (error) return <p className="text-sm text-muted-foreground">News search failed.</p>;
  if (!data?.items.length) return <p className="text-sm text-muted-foreground">No recent news found.</p>;
  return (
    <ul className="space-y-3">
      {data.items.map((n) => (
        <li key={n.url} className="text-sm">
          <a href={n.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">
            {n.title}
          </a>
          <div className="text-xs text-muted-foreground">
            {n.source ?? "News"}
            {n.publishedAt ? ` · ${formatDistanceToNow(new Date(n.publishedAt), { addSuffix: true })}` : ""}
          </div>
        </li>
      ))}
    </ul>
  );
}

function RowDetail({ row, onClose }: { row: EdgeRow | null; onClose: () => void }) {
  return (
    <Sheet open={!!row} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        {row && (
          <div className="space-y-6">
            <SheetHeader>
              <SheetTitle className="text-left">{row.label}</SheetTitle>
              <SheetDescription className="text-left">
                {row.eventTitle}
                {row.eventSubtitle ? ` · ${row.eventSubtitle}` : ""}
              </SheetDescription>
            </SheetHeader>

            <div className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <div className="text-xs text-muted-foreground">YES bid / ask</div>
                <div className="font-mono">
                  {cents(row.yesBid)} / {cents(row.yesAsk)}
                </div>
              </div>
              <div>
                <div className="text-xs text-muted-foreground">NO bid / ask</div>
                <div className="font-mono">
                  {cents(row.noBid)} / {cents(row.noAsk)}
                </div>
              </div>
              {row.group === "mentions" ? (
                <div>
                  <div className="text-xs text-muted-foreground">Base rate · edge</div>
                  <div className="font-mono">
                    {pct(row.baseRate)} · {signedCents(row.edge)} {row.lean ?? ""}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-xs text-muted-foreground">Last · 24h</div>
                  <div className="font-mono">
                    {cents(row.lastPrice)} · {signedCents(row.priceChange24h)}
                  </div>
                </div>
              )}
            </div>

            <Flags row={row} />

            {row.group === "mentions" ? (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Past events ({row.pastEvents.length})</h3>
                <p className="text-xs text-muted-foreground">
                  Source: {row.historySource ?? "none"}. The last two events count double in the base rate.
                  {row.pastEvents.every((e) => !e.snippets?.length) &&
                    " Transcript snippets will show here once a transcript source (earnings calls, Fed press conferences) is connected."}
                </p>
                {row.pastEvents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No past events for this word yet.</p>
                ) : (
                  <ul className="divide-y divide-border rounded-md border">
                    {[...row.pastEvents].reverse().map((e) => (
                      <li key={e.eventTicker} className="p-3 text-sm space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            {e.date ? format(new Date(e.date), "MMM d, yyyy") : e.eventTicker}
                          </span>
                          <Badge variant={e.hit ? "default" : "outline"} className="text-xs">
                            {e.hit ? "Said" : "Not said"}
                            {e.count != null ? ` · ${e.count}×` : ""}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground font-mono">{e.eventTicker}</div>
                        {e.snippets?.map((s, i) => (
                          <blockquote key={i} className="border-l-2 pl-2 text-xs text-muted-foreground">
                            {s}
                          </blockquote>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ) : (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold">Latest news</h3>
                {row.newsQuery ? <NewsList query={row.newsQuery} /> : null}
              </section>
            )}

            {row.rules && (
              <section className="space-y-1">
                <h3 className="text-sm font-semibold">Rules</h3>
                <p className="text-xs text-muted-foreground whitespace-pre-line">{row.rules}</p>
              </section>
            )}

            <Button variant="outline" size="sm" asChild>
              <a href={row.kalshiUrl} target="_blank" rel="noreferrer">
                Open on Kalshi <ExternalLink className="ml-2 h-3 w-3" />
              </a>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function MarketEdge() {
  const [tab, setTab] = useState<EdgeGroup>("mentions");
  const [search, setSearch] = useState("");
  const [quotedOnly, setQuotedOnly] = useState(true);
  const [hideThin, setHideThin] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<EdgeRow | null>(null);

  const { data, isLoading } = useQuery<EdgeScanStatus>({
    queryKey: ["/api/market-edge"],
    refetchInterval: (q) => (q.state.data?.running || !q.state.data?.lastResult ? 5000 : 60000),
    staleTime: 0,
  });

  const refresh = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/market-edge/refresh")).json(),
    onSuccess: (d: EdgeScanStatus) => queryClient.setQueryData(["/api/market-edge"], d),
  });

  const result = data?.lastResult ?? null;
  const running = data?.running || refresh.isPending;

  const byGroup = useMemo(() => {
    const out: Record<EdgeGroup, EdgeRow[]> = { mentions: [], launch: [], news: [] };
    const q = search.trim().toLowerCase();
    for (const r of result?.rows ?? []) {
      if (quotedOnly && r.yesAsk == null && r.noAsk == null) continue;
      if (quotedOnly && (r.yesAsk ?? 0) <= 0 && (r.noAsk ?? 0) <= 0) continue;
      if (hideThin && r.group === "mentions" && (r.flags.includes("thin_data") || r.flags.includes("no_history"))) continue;
      if (q && !`${r.label} ${r.eventTitle} ${r.marketTicker}`.toLowerCase().includes(q)) continue;
      out[r.group].push(r);
    }
    return out;
  }, [result, search, quotedOnly, hideThin]);

  const groups: EdgeGroup[] = ["mentions", "launch", "news"];

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-market-edge">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Target className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight">Market Edge</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Kalshi markets on how companies and leaders talk and launch things, ranked by where the evidence
            differs most from the price. Read-only.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right text-xs text-muted-foreground">
            {result ? (
              <>
                <div>Updated {formatDistanceToNow(new Date(result.finishedAt), { addSuffix: true })}</div>
                {data?.nextRunAt && (
                  <div>Next auto refresh {format(new Date(data.nextRunAt), "h:mm a")}</div>
                )}
              </>
            ) : running ? (
              <div>First scan running…</div>
            ) : null}
          </div>
          <Button onClick={() => refresh.mutate()} disabled={running} data-testid="button-refresh-edge">
            <RefreshCw className={cn("mr-2 h-4 w-4", running && "animate-spin")} />
            {running ? "Scanning…" : "Refresh"}
          </Button>
        </div>
      </div>

      {result && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {groups.map((g) => (
            <Card key={g}>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">{EDGE_GROUP_LABELS[g]}</div>
                <div className="text-2xl font-semibold tabular-nums">{byGroup[g].length}</div>
              </CardContent>
            </Card>
          ))}
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Scan</div>
              <div className="text-sm">
                {result.eventsFound} events · {result.seriesScanned} series · {Math.round(result.durationMs / 1000)}s
              </div>
              <div className="text-xs text-muted-foreground">{result.excludedCount} markets excluded by your list</div>
              {result.errors.length > 0 && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div className="mt-1 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3 w-3" /> {result.errors.length} fetch errors
                    </div>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-sm text-xs">{result.errors.slice(0, 5).join("\n")}</TooltipContent>
                </Tooltip>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-80">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search word, company or ticker"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setLimit(PAGE_SIZE);
            }}
            className="pl-9"
            data-testid="input-search-edge"
          />
        </div>
        <div className="flex items-center gap-2">
          <Switch id="quoted-only" checked={quotedOnly} onCheckedChange={setQuotedOnly} />
          <Label htmlFor="quoted-only" className="text-sm">
            Only markets with quotes
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="hide-thin" checked={hideThin} onCheckedChange={setHideThin} data-testid="switch-hide-thin" />
          <Label htmlFor="hide-thin" className="text-sm">
            Hide mentions with under 4 past events
          </Label>
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as EdgeGroup);
          setLimit(PAGE_SIZE);
        }}
      >
        <TabsList>
          {groups.map((g) => (
            <TabsTrigger key={g} value={g} data-testid={`tab-edge-${g}`}>
              {EDGE_GROUP_LABELS[g]}
              <Badge variant="secondary" className="ml-2 text-xs">
                {byGroup[g].length}
              </Badge>
            </TabsTrigger>
          ))}
        </TabsList>

        {groups.map((g) => (
          <TabsContent key={g} value={g}>
            <Card>
              <CardContent className="p-0">
                {isLoading || (!result && running) ? (
                  <div className="space-y-2 p-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : byGroup[g].length === 0 ? (
                  <p className="p-6 text-sm text-muted-foreground">No markets in this group right now.</p>
                ) : g === "mentions" ? (
                  <MentionTable rows={byGroup[g].slice(0, limit)} onSelect={setSelected} />
                ) : (
                  <MoveTable rows={byGroup[g].slice(0, limit)} onSelect={setSelected} />
                )}
              </CardContent>
            </Card>
            {byGroup[g].length > limit && (
              <div className="mt-3 flex justify-center">
                <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                  Show more ({byGroup[g].length - limit} left)
                </Button>
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>

      <RowDetail row={selected} onClose={() => setSelected(null)} />
    </div>
  );
}
