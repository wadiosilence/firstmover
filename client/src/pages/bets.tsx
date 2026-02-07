/**
 * @file client/src/pages/bets.tsx
 * @description Bet feed page for tracking prediction market activity.
 * 
 * This page displays a filterable, sortable feed of bets from tracked
 * prediction market accounts. Features include:
 * - Filter panel with platform, account age, and bet size filters
 * - Tabs for filtering by bet type (all, large, YES, NO, first bets)
 * - CSV export functionality (Pro feature)
 * - Real-time refresh capability
 * 
 * The fresh accounts filter (0-48h) is a Pro-only feature.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BetCard } from "@/components/bet-card";
import { FilterPanel } from "@/components/filter-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Activity, TrendingUp, DollarSign, Zap, Sparkles, Download } from "lucide-react";
import type { Bet, FilterOptions } from "@shared/schema";
import { format } from "date-fns";
import { ProBadge } from "@/components/pro-badge";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { useSubscription } from "@/hooks/use-subscription";

export default function Bets() {
  const { isPro, features, isReady } = useSubscription();
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);

  const [filters, setFilters] = useState<FilterOptions>({
    platform: "all",
    accountAgeMin: 1,
    accountAgeMax: 28,
    minBetSize: 0,
    sortBy: "timestamp",
    sortOrder: "desc",
  });

  const [activeTab, setActiveTab] = useState("all");

  const queryParams: Record<string, string> = {
    platform: filters.platform,
    accountAgeMin: String(filters.accountAgeMin),
    accountAgeMax: String(filters.accountAgeMax),
    minBetSize: String(filters.minBetSize),
    sortBy: filters.sortBy,
    sortOrder: filters.sortOrder,
  };
  
  if (filters.accountAgeHoursMax !== undefined) {
    queryParams.accountAgeHoursMax = String(filters.accountAgeHoursMax);
  }
  
  if (activeTab === "first") {
    queryParams.isFirstBet = "true";
  }
  
  const queryString = new URLSearchParams(queryParams).toString();

  const {
    data: bets,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery<Bet[]>({
    queryKey: [`/api/bets?${queryString}`],
  });

  const filteredBets = bets?.filter((bet) => {
    if (activeTab === "large") return bet.amount >= 1000;
    if (activeTab === "yes") return bet.side === "YES";
    if (activeTab === "no") return bet.side === "NO";
    if (activeTab === "first") return true;
    return true;
  });

  const handleRefresh = () => {
    refetch();
  };

  const handleExportCSV = () => {
    if (isReady && !features.csvExport) {
      setShowUpgradePrompt(true);
      return;
    }
    if (!filteredBets || filteredBets.length === 0) return;

    const headers = [
      "ID",
      "Username",
      "Platform",
      "Market",
      "Side",
      "Amount (USD)",
      "Price",
      "Account Age (Days)",
      "Account Age (Hours)",
      "First Bet",
      "Cluster ID",
      "Timestamp",
    ];

    const rows = filteredBets.map((bet) => [
      bet.id,
      bet.username,
      bet.platform,
      bet.marketTitle,
      bet.side,
      bet.amount.toFixed(2),
      bet.price.toFixed(2),
      bet.accountAgeDays ?? "",
      bet.accountAgeHours ?? "",
      bet.isFirstBet ? "Yes" : "No",
      bet.clusterId ?? "",
      format(new Date(bet.timestamp), "yyyy-MM-dd HH:mm:ss"),
    ]);

    const csvContent = [
      headers.join(","),
      ...rows.map((row) =>
        row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(",")
      ),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `marketpulse-bets-${format(new Date(), "yyyy-MM-dd-HHmmss")}.csv`
    );
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-bets">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Bet Feed</h1>
            <div className="flex items-center gap-1 px-2 py-1 rounded-md bg-chart-2/10 text-chart-2 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-chart-2 animate-pulse" />
              Live
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            disabled={!filteredBets || filteredBets.length === 0}
            data-testid="button-export-csv"
          >
            <Download className="w-4 h-4 mr-2" />
            Export CSV
            {isReady && !isPro && <ProBadge className="ml-2" />}
          </Button>
          <UpgradePrompt
            feature="csvExport"
            open={showUpgradePrompt}
            onOpenChange={setShowUpgradePrompt}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          Real-time betting activity from prediction markets. Kalshi trades are synced automatically. Polymarket trades require API key configuration.
        </p>
      </div>

      <FilterPanel
        filters={filters}
        onFiltersChange={setFilters}
        onRefresh={handleRefresh}
        isRefreshing={isRefetching}
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="all" className="gap-2" data-testid="tab-all-bets">
            <Activity className="w-4 h-4" />
            All Bets
          </TabsTrigger>
          <TabsTrigger value="large" className="gap-2" data-testid="tab-large-bets">
            <DollarSign className="w-4 h-4" />
            Large ($1K+)
          </TabsTrigger>
          <TabsTrigger value="yes" className="gap-2" data-testid="tab-yes-bets">
            <TrendingUp className="w-4 h-4" />
            YES
          </TabsTrigger>
          <TabsTrigger value="no" className="gap-2" data-testid="tab-no-bets">
            <TrendingUp className="w-4 h-4 rotate-180" />
            NO
          </TabsTrigger>
          <TabsTrigger value="first" className="gap-2" data-testid="tab-first-bets">
            <Sparkles className="w-4 h-4" />
            First Bets
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          <ScrollArea className="h-[calc(100vh-320px)]">
            <div className="flex flex-col gap-3 pr-4">
              {isLoading ? (
                <>
                  {[...Array(10)].map((_, i) => (
                    <Card key={i}>
                      <CardContent className="p-4">
                        <Skeleton className="h-20" />
                      </CardContent>
                    </Card>
                  ))}
                </>
              ) : filteredBets && filteredBets.length > 0 ? (
                filteredBets.map((bet) => (
                  <BetCard key={bet.id} bet={bet} />
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Zap className="w-12 h-12 text-muted-foreground/50 mb-4" />
                  <p className="text-muted-foreground">
                    No bets match your filters
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Try adjusting your filter criteria
                  </p>
                </div>
              )}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </div>
  );
}
