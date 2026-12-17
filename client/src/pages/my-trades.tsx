/**
 * @file client/src/pages/my-trades.tsx
 * @description My Trades: Wade's own Kalshi positions and results, synced
 * read-only from /portfolio. Open positions (avg cost vs current price),
 * settled markets (avg cost, payout, P&L) and running totals.
 */

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertTriangle, ExternalLink, RefreshCw, Search, Wallet } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import type { MyTradesResponse } from "@shared/myTrades";

const usd = (v: number | null | undefined, signed = false) => {
  if (v == null) return "—";
  const s = Math.abs(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
  if (!signed) return v < 0 ? `-${s}` : s;
  return v > 0 ? `+${s}` : v < 0 ? `-${s}` : s;
};
const cents = (v: number | null | undefined) => (v == null ? "—" : `${parseFloat((v * 100).toFixed(1))}¢`);
const qty = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const pnlClass = (v: number | null | undefined) =>
  v == null || v === 0 ? "" : v > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400";

function marketUrl(ticker: string) {
  return `https://kalshi.com/markets/${encodeURIComponent(ticker.split("-")[0].toLowerCase())}`;
}

function Stat({ label, value, sub, className }: { label: string; value: string; sub?: string; className?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={cn("text-2xl font-semibold tabular-nums", className)}>{value}</div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
}

function SideBadge({ side }: { side: "yes" | "no" }) {
  return (
    <Badge variant="outline" className={cn("uppercase", side === "yes" ? "border-emerald-500/50" : "border-red-500/50")}>
      {side}
    </Badge>
  );
}

function MarketCell({ ticker, title }: { ticker: string; title: string | null }) {
  return (
    <div className="flex flex-col">
      <span className="font-medium">{title ?? ticker}</span>
      <a href={marketUrl(ticker)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline">
        {ticker} <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}

export default function MyTrades() {
  const [search, setSearch] = useState("");
  const { data, isLoading } = useQuery<MyTradesResponse>({
    queryKey: ["/api/my-trades"],
    refetchInterval: (q) => (q.state.data?.sync.running ? 5000 : 5 * 60 * 1000),
    staleTime: 0,
  });

  const sync = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/my-trades/sync")).json(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/my-trades"] }),
  });

  const running = data?.sync.running || sync.isPending;
  const q = search.trim().toLowerCase();
  const open = useMemo(
    () => (data?.open ?? []).filter((p) => !q || `${p.title ?? ""} ${p.ticker}`.toLowerCase().includes(q)),
    [data, q],
  );
  const settled = useMemo(
    () => (data?.settled ?? []).filter((s) => !q || `${s.title ?? ""} ${s.ticker}`.toLowerCase().includes(q)),
    [data, q],
  );
  const t = data?.totals;
  const last = data?.sync.lastRun;

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-my-trades">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight">My Trades</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Your Kalshi fills, positions and settlements, synced read-only 4 times a day (8am, noon, 6pm, 11pm ET).
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right text-xs text-muted-foreground">
            {last && (
              <div className="flex items-center justify-end gap-1">
                {last.status === "error" && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <AlertTriangle className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-sm text-xs">{last.error}</TooltipContent>
                  </Tooltip>
                )}
                Last sync {last.status === "error" ? "failed" : ""} {formatDistanceToNow(new Date(last.startedAt), { addSuffix: true })}
              </div>
            )}
            {data?.sync.nextRunAt && <div>Next sync {format(new Date(data.sync.nextRunAt), "EEE h:mm a")}</div>}
            {data?.sync.sheetsExport && <div>Google Sheet export on</div>}
          </div>
          <Button onClick={() => sync.mutate()} disabled={running || data?.sync.configured === false} data-testid="button-sync-trades">
            <RefreshCw className={cn("mr-2 h-4 w-4", running && "animate-spin")} />
            {running ? "Syncing…" : "Sync now"}
          </Button>
        </div>
      </div>

      {data?.sync.configured === false && (
        <Card className="border-amber-500/50">
          <CardContent className="p-4 text-sm">
            Add <code>KALSHI_API_KEY_ID</code> and <code>KALSHI_PRIVATE_KEY</code> in Replit Secrets, then restart the app.
          </CardContent>
        </Card>
      )}
      {sync.isError && (
        <Card className="border-red-500/50">
          <CardContent className="p-4 text-sm">Sync failed: {(sync.error as Error).message}</CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
      ) : t ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="Total P&L (settled)" value={usd(t.totalPnl, true)} className={pnlClass(t.totalPnl)} sub={`after ${usd(t.totalFees)} fees`} />
          <Stat label="Win rate" value={t.winRate == null ? "—" : `${Math.round(t.winRate * 100)}%`} sub={`${t.wins} won · ${t.losses} lost · ${t.settledMarkets} settled`} />
          <Stat label="Open positions" value={String(t.openPositions)} sub={`${usd(t.openCost)} cost · ${usd(t.openValue)} at bid`} />
          <Stat label="Unrealized P&L" value={usd(t.unrealizedPnl, true)} className={pnlClass(t.unrealizedPnl)} sub="if sold at the bid now" />
          <Stat label="Cash balance" value={usd(data?.balance)} sub={`${data?.fillCount ?? 0} fills on record`} />
        </div>
      ) : null}

      <div className="relative md:w-80">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search market or ticker" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      <Tabs defaultValue="open">
        <TabsList>
          <TabsTrigger value="open">Open ({open.length})</TabsTrigger>
          <TabsTrigger value="settled">Settled ({settled.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="open">
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Market</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead className="text-right">Contracts</TableHead>
                  <TableHead className="text-right">Avg cost</TableHead>
                  <TableHead className="text-right">Bid now</TableHead>
                  <TableHead className="text-right">Last</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Unrealized</TableHead>
                  <TableHead>Closes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {open.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="text-center text-sm text-muted-foreground">No open positions.</TableCell></TableRow>
                ) : open.map((p) => (
                  <TableRow key={p.ticker}>
                    <TableCell><MarketCell ticker={p.ticker} title={p.title} /></TableCell>
                    <TableCell><SideBadge side={p.side} /></TableCell>
                    <TableCell className="text-right tabular-nums">{qty(p.count)}</TableCell>
                    <TableCell className="text-right tabular-nums">{cents(p.avgCost)}</TableCell>
                    <TableCell className="text-right tabular-nums">{cents(p.currentPrice)}</TableCell>
                    <TableCell className="text-right tabular-nums">{cents(p.lastPrice)}</TableCell>
                    <TableCell className="text-right tabular-nums">{usd(p.costBasis)}</TableCell>
                    <TableCell className={cn("text-right tabular-nums", pnlClass(p.unrealizedPnl))}>{usd(p.unrealizedPnl, true)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{p.closeTime ? format(new Date(p.closeTime), "MMM d") : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="settled">
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Market</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead className="text-right">Contracts</TableHead>
                  <TableHead className="text-right">Avg cost</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Payout</TableHead>
                  <TableHead className="text-right">Fees</TableHead>
                  <TableHead className="text-right">P&L</TableHead>
                  <TableHead>Settled</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {settled.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center text-sm text-muted-foreground">No settled markets yet.</TableCell></TableRow>
                ) : settled.map((s) => (
                  <TableRow key={s.ticker}>
                    <TableCell><MarketCell ticker={s.ticker} title={s.title} /></TableCell>
                    <TableCell>{s.count === 0 ? <span className="text-xs text-muted-foreground">traded out</span> : <SideBadge side={s.side} />}</TableCell>
                    <TableCell className="uppercase text-xs">{s.marketResult}</TableCell>
                    <TableCell className="text-right tabular-nums">{qty(s.count)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {s.basis === "settlement" ? (
                        <Tooltip>
                          <TooltipTrigger className="underline decoration-dotted">{cents(s.avgCost)}</TooltipTrigger>
                          <TooltipContent className="text-xs">No fills on record for this market; using Kalshi's settlement totals.</TooltipContent>
                        </Tooltip>
                      ) : cents(s.avgCost)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{usd(s.cost)}</TableCell>
                    <TableCell className="text-right tabular-nums">{usd(s.payout)}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">{usd(s.fees)}</TableCell>
                    <TableCell className={cn("text-right tabular-nums font-medium", pnlClass(s.pnl))}>{usd(s.pnl, true)}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{format(new Date(s.settledTime), "MMM d, yyyy")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
