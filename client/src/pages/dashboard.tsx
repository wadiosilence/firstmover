/**
 * @file client/src/pages/dashboard.tsx
 * @description Main dashboard page for MarketPulse.
 * 
 * Provides an overview of prediction market activity:
 * - Key statistics (tracked users, bets today, volume, avg account age)
 * - Recent bets feed with live updates
 * - Hot markets section with highest volume markets
 * 
 * This is the default landing page for authenticated users.
 * Data is fetched via TanStack Query with automatic caching.
 */

import { useQuery } from "@tanstack/react-query";
import { Users, Activity, DollarSign, TrendingUp, Clock, Zap } from "lucide-react";
import { StatCard } from "@/components/stat-card";
import { BetCard } from "@/components/bet-card";
import { MarketCard } from "@/components/market-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { DashboardStats, Bet, Market } from "@shared/schema";

export default function Dashboard() {
  const { data: stats, isLoading: statsLoading } = useQuery<DashboardStats>({
    queryKey: ["/api/stats"],
  });

  const { data: recentBets, isLoading: betsLoading } = useQuery<Bet[]>({
    queryKey: ["/api/bets?limit=5"],
  });

  const { data: hotMarkets, isLoading: marketsLoading } = useQuery<Market[]>({
    queryKey: ["/api/markets?limit=4&sort=volume"],
  });

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-dashboard">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Track betting activity from new accounts on prediction markets
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statsLoading ? (
          <>
            {[...Array(4)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-6">
                  <Skeleton className="h-20" />
                </CardContent>
              </Card>
            ))}
          </>
        ) : (
          <>
            <StatCard
              title="Tracked Users"
              value={stats?.totalTrackedUsers || 0}
              subtitle="New accounts (1-4 weeks)"
              icon={Users}
              trend={{ value: 12, isPositive: true }}
            />
            <StatCard
              title="Bets Today"
              value={stats?.totalBetsToday || 0}
              subtitle="From tracked accounts"
              icon={Activity}
              trend={{ value: 8, isPositive: true }}
            />
            <StatCard
              title="Volume Today"
              value={`$${formatVolume(stats?.totalVolumeToday || 0)}`}
              subtitle="Total bet amount"
              icon={DollarSign}
              trend={{ value: -3, isPositive: false }}
            />
            <StatCard
              title="Avg Account Age"
              value={`${stats?.avgAccountAge || 0} days`}
              subtitle="Of active bettors"
              icon={Clock}
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 pb-4">
              <div className="flex items-center gap-2">
                <CardTitle className="text-lg font-medium">Recent Bets</CardTitle>
                <Badge variant="secondary" className="text-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-chart-2 mr-1.5 animate-pulse" />
                  Live
                </Badge>
              </div>
              <a
                href="/bets"
                className="text-sm text-primary hover:underline"
                data-testid="link-view-all-bets"
              >
                View all
              </a>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="h-[400px]">
                <div className="flex flex-col gap-3 p-4 pt-0">
                  {betsLoading ? (
                    <>
                      {[...Array(5)].map((_, i) => (
                        <Card key={i}>
                          <CardContent className="p-4">
                            <Skeleton className="h-20" />
                          </CardContent>
                        </Card>
                      ))}
                    </>
                  ) : recentBets && recentBets.length > 0 ? (
                    recentBets.map((bet) => (
                      <BetCard key={bet.id} bet={bet} />
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <Zap className="w-10 h-10 text-muted-foreground/50 mb-3" />
                      <p className="text-sm text-muted-foreground">
                        No recent bets from tracked accounts
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Bets will appear here as they happen
                      </p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </div>

        <div>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4 pb-4">
              <CardTitle className="text-lg font-medium">Hot Markets</CardTitle>
              <a
                href="/markets"
                className="text-sm text-primary hover:underline"
                data-testid="link-view-all-markets"
              >
                View all
              </a>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="h-[400px]">
                <div className="flex flex-col gap-3 p-4 pt-0">
                  {marketsLoading ? (
                    <>
                      {[...Array(4)].map((_, i) => (
                        <Card key={i}>
                          <CardContent className="p-4">
                            <Skeleton className="h-24" />
                          </CardContent>
                        </Card>
                      ))}
                    </>
                  ) : hotMarkets && hotMarkets.length > 0 ? (
                    hotMarkets.map((market) => (
                      <MarketCard key={market.id} market={market} />
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                      <TrendingUp className="w-10 h-10 text-muted-foreground/50 mb-3" />
                      <p className="text-sm text-muted-foreground">
                        No markets available
                      </p>
                    </div>
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function formatVolume(volume: number): string {
  if (volume >= 1000000) {
    return (volume / 1000000).toFixed(1) + "M";
  }
  if (volume >= 1000) {
    return (volume / 1000).toFixed(1) + "K";
  }
  return volume.toFixed(0);
}
