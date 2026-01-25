import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  CheckCircle2, 
  TrendingUp, 
  Filter,
  Calendar,
  ExternalLink,
  ArrowUpDown,
  Users,
  Clock
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";

interface Market {
  id: string;
  title: string;
  platform: string;
  category: string | null;
  currentPrice: number | null;
  volume: number | null;
  status: string | null;
  createdAt: string | null;
  externalUrl: string | null;
}

interface MarketListResult {
  markets: Market[];
  total: number;
}

interface BetStats {
  marketId: string;
  betCount: number;
  freshAccountBets: number;
}

export default function AdminResolveMarkets() {
  const { toast } = useToast();
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [freshAccountsOnly, setFreshAccountsOnly] = useState(false);
  const [sortBy, setSortBy] = useState<string>("recent");
  const [resolveModalOpen, setResolveModalOpen] = useState(false);
  const [selectedMarket, setSelectedMarket] = useState<Market | null>(null);
  const [outcome, setOutcome] = useState<string>("");
  const [customOutcome, setCustomOutcome] = useState<string>("");
  const [resolutionSource, setResolutionSource] = useState<string>("");
  const [resolvedAt, setResolvedAt] = useState<string>(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  });

  const { data: marketsData, isLoading } = useQuery<MarketListResult>({
    queryKey: ["/api/markets", platformFilter, freshAccountsOnly, sortBy, "unresolved"],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("status", "active");
      if (platformFilter !== "all") params.set("platform", platformFilter);
      if (freshAccountsOnly) params.set("freshAccountsOnly", "true");
      params.set("sortBy", sortBy);
      params.set("limit", "100");
      const res = await fetch(`/api/markets?${params.toString()}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch markets");
      return res.json();
    },
  });

  const { data: betStats } = useQuery<Record<string, BetStats>>({
    queryKey: ["/api/admin/market-bet-stats"],
    queryFn: async () => {
      const res = await fetch("/api/admin/market-bet-stats", { credentials: "include" });
      if (!res.ok) return {};
      return res.json();
    },
  });

  const resolveMutation = useMutation({
    mutationFn: async ({ marketId, outcome, resolvedAt, source }: { 
      marketId: string; 
      outcome: string;
      resolvedAt: string;
      source?: string;
    }) => {
      return apiRequest("POST", `/api/admin/markets/${marketId}/resolve`, { 
        outcome, 
        resolved_at: resolvedAt,
        source
      });
    },
    onSuccess: () => {
      toast({ title: "Market resolved", description: "Market has been marked as resolved" });
      queryClient.invalidateQueries({ queryKey: ["/api/markets"] });
      setResolveModalOpen(false);
      setSelectedMarket(null);
      setOutcome("");
      setResolutionSource("");
    },
    onError: (error: any) => {
      toast({ 
        title: "Failed to resolve market", 
        description: error?.message || "Please try again", 
        variant: "destructive" 
      });
    },
  });

  const handleOpenResolveModal = (market: Market) => {
    setSelectedMarket(market);
    setOutcome("");
    setCustomOutcome("");
    setResolutionSource("");
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    setResolvedAt(now.toISOString().slice(0, 16));
    setResolveModalOpen(true);
  };

  const handleConfirmResolve = () => {
    if (!selectedMarket || !outcome) return;
    const finalOutcome = outcome === "OTHER" ? customOutcome : outcome;
    if (!finalOutcome) return;
    resolveMutation.mutate({
      marketId: selectedMarket.id,
      outcome: finalOutcome,
      resolvedAt: new Date(resolvedAt).toISOString(),
      source: resolutionSource || undefined,
    });
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "N/A";
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  };

  const formatVolume = (volume: number | null): string => {
    if (!volume) return "$0";
    if (volume >= 1000000) return "$" + (volume / 1000000).toFixed(1) + "M";
    if (volume >= 1000) return "$" + (volume / 1000).toFixed(1) + "K";
    return "$" + volume.toFixed(0);
  };

  const unresolvedMarkets = marketsData?.markets?.filter(m => m.status === "active") || [];

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-admin-resolve-markets">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">Resolve Markets</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Manually resolve prediction markets with their outcomes
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            Unresolved Markets
          </CardTitle>
          <CardDescription>
            {unresolvedMarkets.length} markets awaiting resolution
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select value={platformFilter} onValueChange={setPlatformFilter}>
                <SelectTrigger className="w-[140px]" data-testid="select-platform-filter">
                  <SelectValue placeholder="Platform" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Platforms</SelectItem>
                  <SelectItem value="polymarket">Polymarket</SelectItem>
                  <SelectItem value="kalshi">Kalshi</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2">
              <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="w-[160px]" data-testid="select-sort-by">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Most Recent</SelectItem>
                  <SelectItem value="volume">Most Volume</SelectItem>
                  <SelectItem value="bets">Most Bets</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button
              variant={freshAccountsOnly ? "default" : "outline"}
              size="sm"
              onClick={() => setFreshAccountsOnly(!freshAccountsOnly)}
              className="gap-2"
              data-testid="button-fresh-accounts-filter"
            >
              <Users className="h-4 w-4" />
              Fresh Account Bets Only
            </Button>
          </div>

          {isLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : unresolvedMarkets.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <CheckCircle2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p>No unresolved markets found</p>
              <p className="text-sm">All markets have been resolved or none match your filters</p>
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[40%]">Market</TableHead>
                    <TableHead>Platform</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead>Volume</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {unresolvedMarkets.map((market) => {
                    const stats = betStats?.[market.id];
                    return (
                      <TableRow key={market.id} data-testid={`row-market-${market.id}`}>
                        <TableCell>
                          <div className="flex flex-col gap-1">
                            <span className="font-medium text-sm line-clamp-2">
                              {market.title}
                            </span>
                            <div className="flex items-center gap-2">
                              {market.category && (
                                <Badge variant="secondary" className="text-xs">
                                  {market.category}
                                </Badge>
                              )}
                              {stats?.freshAccountBets && stats.freshAccountBets > 0 && (
                                <Badge variant="outline" className="text-xs gap-1">
                                  <Clock className="h-3 w-3" />
                                  {stats.freshAccountBets} fresh
                                </Badge>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge 
                            variant="outline" 
                            className={market.platform === "polymarket" 
                              ? "border-purple-500/50 text-purple-600 dark:text-purple-400" 
                              : "border-blue-500/50 text-blue-600 dark:text-blue-400"
                            }
                          >
                            {market.platform}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          <div className="flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            {formatDate(market.createdAt)}
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-sm">
                          {formatVolume(market.volume)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {market.externalUrl && (
                              <Button
                                variant="ghost"
                                size="icon"
                                asChild
                              >
                                <a 
                                  href={market.externalUrl} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  data-testid={`link-external-${market.id}`}
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </a>
                              </Button>
                            )}
                            <Button
                              size="sm"
                              onClick={() => handleOpenResolveModal(market)}
                              data-testid={`button-resolve-${market.id}`}
                            >
                              Resolve
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={resolveModalOpen} onOpenChange={setResolveModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Resolve Market</DialogTitle>
            <DialogDescription className="line-clamp-2">
              {selectedMarket?.title}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="outcome">Outcome</Label>
              <Select value={outcome} onValueChange={setOutcome}>
                <SelectTrigger data-testid="select-outcome">
                  <SelectValue placeholder="Select outcome" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="YES">Yes</SelectItem>
                  <SelectItem value="NO">No</SelectItem>
                  <SelectItem value="CANCELLED">Cancelled / Void</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
              {outcome === "OTHER" && (
                <Input
                  placeholder="Enter custom outcome..."
                  value={customOutcome}
                  onChange={(e) => setCustomOutcome(e.target.value)}
                  data-testid="input-custom-outcome"
                />
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="resolved-at">Resolution Date/Time</Label>
              <Input
                id="resolved-at"
                type="datetime-local"
                value={resolvedAt}
                onChange={(e) => setResolvedAt(e.target.value)}
                data-testid="input-resolved-at"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="source">Resolution Source (optional)</Label>
              <Input
                id="source"
                placeholder="e.g., Official announcement, news article URL..."
                value={resolutionSource}
                onChange={(e) => setResolutionSource(e.target.value)}
                data-testid="input-resolution-source"
              />
            </div>
          </div>

          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={() => setResolveModalOpen(false)}
              data-testid="button-cancel-resolve"
            >
              Cancel
            </Button>
            <Button 
              onClick={handleConfirmResolve}
              disabled={!outcome || (outcome === "OTHER" && !customOutcome) || resolveMutation.isPending}
              data-testid="button-confirm-resolve"
            >
              {resolveMutation.isPending ? "Resolving..." : "Confirm Resolution"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
