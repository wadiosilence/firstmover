/**
 * @file client/src/pages/pick-scorecard.tsx
 * @description Pick Scorecard: how the daily Kalshi picks did once their
 * markets settled. Record and win rate against what the prices implied,
 * profit on one contract per pick at the limit, how well the estimated
 * chances held up, results by market group, and which picks you traded.
 */

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertTriangle, ClipboardCheck, ExternalLink, RefreshCw } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { cn } from "@/lib/utils";
import { PICK_GROUP_LABELS, type ScoredPick, type ScorecardResponse, type ScoreSummary } from "@shared/picks";

const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}%`);
const pts = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : ""}${Math.round(v * 100)} pts`);
const cents = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)}¢`);
const signedCents = (v: number | null | undefined) => (v == null ? "—" : `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(Math.round(v * 100))}¢`);
const usd = (v: number | null | undefined) => {
  if (v == null) return "—";
  const s = Math.abs(v).toLocaleString("en-US", { style: "currency", currency: "USD" });
  return v > 0 ? `+${s}` : v < 0 ? `-${s}` : s;
};
const tone = (v: number | null | undefined) =>
  v == null || v === 0 ? "" : v > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400";

function marketUrl(ticker: string) {
  return `https://kalshi.com/markets/${encodeURIComponent(ticker.split("-")[0].toLowerCase())}`;
}

function Stat({ label, value, sub, className, hint }: { label: string; value: string; sub?: string; className?: string; hint?: string }) {
  const body = (
    <Card className="h-full">
      <CardContent className="p-4">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={cn("text-2xl font-semibold tabular-nums", className)}>{value}</div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </CardContent>
    </Card>
  );
  if (!hint) return body;
  return (
    <Tooltip>
      <TooltipTrigger asChild><div>{body}</div></TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs">{hint}</TooltipContent>
    </Tooltip>
  );
}

function StatusBadge({ p }: { p: ScoredPick }) {
  if (p.status === "won") return <Badge className="bg-emerald-600 hover:bg-emerald-600">Right</Badge>;
  if (p.status === "lost") return <Badge variant="destructive">Wrong</Badge>;
  if (p.status === "void") return <Badge variant="secondary">Void</Badge>;
  return <Badge variant="outline">Open</Badge>;
}

function SummaryRow({ label, s }: { label: string; s: ScoreSummary }) {
  return (
    <TableRow>
      <TableCell className="font-medium">{label}</TableCell>
      <TableCell className="text-right tabular-nums">{s.wins}-{s.losses}</TableCell>
      <TableCell className="text-right tabular-nums">{pct(s.winRate)}</TableCell>
      <TableCell className="text-right tabular-nums">{pct(s.avgPrice)}</TableCell>
      <TableCell className={cn("text-right tabular-nums", tone(s.edgeVsMarket))}>{pts(s.edgeVsMarket)}</TableCell>
      <TableCell className={cn("text-right tabular-nums", tone(s.pnlAtLimit))}>{signedCents(s.pnlAtLimit)}</TableCell>
      <TableCell className="text-right tabular-nums text-muted-foreground">{s.open}</TableCell>
    </TableRow>
  );
}

function PicksTable({ picks }: { picks: ScoredPick[] }) {
  return (
    <Card>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Market</TableHead>
            <TableHead>Lean</TableHead>
            <TableHead className="text-right">Price</TableHead>
            <TableHead className="text-right">Limit</TableHead>
            <TableHead className="text-right">Est.</TableHead>
            <TableHead>Result</TableHead>
            <TableHead className="text-right">P&L / contract</TableHead>
            <TableHead>You</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {picks.length === 0 ? (
            <TableRow><TableCell colSpan={9} className="text-center text-sm text-muted-foreground">No picks here yet.</TableCell></TableRow>
          ) : picks.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{format(parseISO(p.pickDate), "MMM d")}</TableCell>
              <TableCell>
                <div className="flex flex-col">
                  {p.why ? (
                    <Tooltip>
                      <TooltipTrigger className="text-left font-medium underline decoration-dotted decoration-muted-foreground/50">{p.market}</TooltipTrigger>
                      <TooltipContent className="max-w-sm text-xs">{p.why}</TooltipContent>
                    </Tooltip>
                  ) : <span className="font-medium">{p.market}</span>}
                  <a href={marketUrl(p.ticker)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline">
                    {p.ticker} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant="outline" className={cn("uppercase", p.lean === "yes" ? "border-emerald-500/50" : "border-red-500/50")}>{p.lean}</Badge>
              </TableCell>
              <TableCell className="text-right tabular-nums">{cents(p.price)}</TableCell>
              <TableCell className="text-right tabular-nums">{cents(p.limit)}</TableCell>
              <TableCell className="text-right tabular-nums">{pct(p.estChance)}</TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <StatusBadge p={p} />
                  {p.result && p.result !== "void" && <span className="text-xs uppercase text-muted-foreground">{p.result}</span>}
                </div>
              </TableCell>
              <TableCell className={cn("text-right tabular-nums", tone(p.pnlAtLimit))}>{signedCents(p.pnlAtLimit)}</TableCell>
              <TableCell className="text-xs">
                {p.trade ? (
                  <div className="flex flex-col">
                    <span>{p.trade.contracts} @ {cents(p.trade.avgPrice)}</span>
                    {p.trade.pnl != null && <span className={tone(p.trade.pnl)}>{usd(p.trade.pnl)}</span>}
                  </div>
                ) : <span className="text-muted-foreground">—</span>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

export default function PickScorecard() {
  const [tab, setTab] = useState("settled");
  const { data, isLoading } = useQuery<ScorecardResponse>({ queryKey: ["/api/picks"], staleTime: 0, refetchInterval: 5 * 60 * 1000 });
  const sync = useMutation({
    mutationFn: async () => (await apiRequest("POST", "/api/picks/sync")).json(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/picks"] }),
  });

  const s = data?.summary;
  const settled = useMemo(() => (data?.picks ?? []).filter((p) => p.status === "won" || p.status === "lost"), [data]);
  const open = useMemo(() => (data?.picks ?? []).filter((p) => p.status === "open"), [data]);
  const traded = useMemo(() => (data?.picks ?? []).filter((p) => p.trade), [data]);

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-pick-scorecard">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-semibold tracking-tight">Pick Scorecard</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            How the daily Kalshi picks did once their markets settled, graded 4 times a day from the Picks tab of your sheet.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right text-xs text-muted-foreground">
            {data?.sync.lastError && (
              <div className="flex items-center justify-end gap-1 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-3 w-3" /> Last grading failed: {data.sync.lastError}
              </div>
            )}
            {data?.sync.lastRunAt && <div>Graded {formatDistanceToNow(new Date(data.sync.lastRunAt), { addSuffix: true })}</div>}
            {!!data?.sync.skippedRows && <div>{data.sync.skippedRows} sheet rows couldn't be read</div>}
          </div>
          <Button onClick={() => sync.mutate()} disabled={sync.isPending || data?.sync.sheetConfigured === false} data-testid="button-grade-picks">
            <RefreshCw className={cn("mr-2 h-4 w-4", sync.isPending && "animate-spin")} />
            {sync.isPending ? "Grading…" : "Grade now"}
          </Button>
        </div>
      </div>

      {data?.sync.sheetConfigured === false && (
        <Card className="border-amber-500/50">
          <CardContent className="p-4 text-sm">
            Add <code>GOOGLE_SHEET_ID</code> and <code>GOOGLE_SERVICE_ACCOUNT_JSON</code> to this environment's secrets to read the Picks tab. The scheduled job already has them.
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : s ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="Record" value={`${s.wins}-${s.losses}`} sub={`${pct(s.winRate)} right · ${s.open} still open`} />
          <Stat
            label="Edge vs. the market"
            value={pts(s.edgeVsMarket)}
            className={tone(s.edgeVsMarket)}
            sub={`${pct(s.winRate)} right vs. ${pct(s.avgPrice)} the prices implied`}
            hint="Win rate minus the average price paid at the limit. Above zero means the picks were right more often than the market expected."
          />
          <Stat
            label="1 contract per pick"
            value={signedCents(s.pnlAtLimit)}
            className={tone(s.pnlAtLimit)}
            sub={s.roi == null ? "at the posted limit" : `${s.roi > 0 ? "+" : ""}${Math.round(s.roi * 100)}% on cost, at the limit`}
            hint="Profit if you'd bought one contract of every settled pick at its suggested limit price, before fees."
          />
          <Stat
            label="Estimate accuracy"
            value={s.brier == null ? "—" : s.brier.toFixed(3)}
            sub={s.marketBrier == null ? "Brier score, lower is better" : `market's prices: ${s.marketBrier.toFixed(3)} (lower wins)`}
            hint="Brier score: the average squared gap between the estimated chance and what happened. 0 is perfect, 0.25 is a coin flip. Compared against the market's own prices."
          />
          <Stat
            label="Picks you traded"
            value={`${data!.traded.wins}-${data!.traded.settled - data!.traded.wins}`}
            sub={data!.traded.pnl == null ? `${data!.traded.picks} traded` : `${usd(data!.traded.pnl)} your P&L on those markets`}
          />
        </div>
      ) : null}

      {s && s.settled > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">By market type</CardTitle></CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Group</TableHead>
                  <TableHead className="text-right">Record</TableHead>
                  <TableHead className="text-right">Right</TableHead>
                  <TableHead className="text-right">Implied</TableHead>
                  <TableHead className="text-right">Edge</TableHead>
                  <TableHead className="text-right">P&L</TableHead>
                  <TableHead className="text-right">Open</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data!.byGroup.map((g) => <SummaryRow key={g.group} label={PICK_GROUP_LABELS[g.group]} s={g.summary} />)}
                <SummaryRow label="All picks" s={s} />
              </TableBody>
            </Table>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">When I said X%, how often was I right?</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-3">
              {data!.calibration.filter((b) => b.picks > 0).map((b) => (
                <div key={b.label} className="flex items-center gap-3 text-sm">
                  <div className="w-20 shrink-0 text-muted-foreground">{b.label}</div>
                  <div className="relative h-5 flex-1 rounded bg-muted">
                    <div className="absolute inset-y-0 left-0 rounded bg-primary/70" style={{ width: `${(b.winRate ?? 0) * 100}%` }} />
                    <div className="absolute inset-y-[-3px] w-0.5 bg-foreground" style={{ left: `${(b.avgEstChance ?? 0) * 100}%` }} title="Average estimate" />
                  </div>
                  <div className="w-28 shrink-0 text-right tabular-nums">{pct(b.winRate)} of {b.picks}</div>
                </div>
              ))}
              <p className="text-xs text-muted-foreground">Bar = how often the picks in that range were right. Line = the average estimate. A bar short of its line means the estimates ran high.</p>
            </CardContent>
          </Card>
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="settled">Settled ({settled.length})</TabsTrigger>
          <TabsTrigger value="open">Open ({open.length})</TabsTrigger>
          <TabsTrigger value="traded">You traded ({traded.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="settled"><PicksTable picks={settled} /></TabsContent>
        <TabsContent value="open"><PicksTable picks={open} /></TabsContent>
        <TabsContent value="traded"><PicksTable picks={traded} /></TabsContent>
      </Tabs>
    </div>
  );
}
