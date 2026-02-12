import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ArrowUpRight, ArrowDownRight, ExternalLink, Sparkles, Link2, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Bet } from "@shared/schema";

function getPlatformUrl(platform: string, marketId: string, marketSlug?: string | null): string {
  if (platform === "polymarket") {
    const slug = marketSlug || marketId.replace(/^pm-/, "");
    return `https://polymarket.com/event/${slug}?via=wade-burrell-yvat`;
  }
  const ticker = marketId.replace(/^ks-/, "");
  return `https://kalshi.com/markets/${ticker}`;
}

interface BetCardProps {
  bet: Bet;
  className?: string;
  showClusterBadge?: boolean;
}

export function BetCard({ bet, className, showClusterBadge = true }: BetCardProps) {
  const isYes = bet.side.toUpperCase() === "YES";
  const isAnonymous = bet.userId === "ks-anonymous";

  return (
    <Card className={cn("overflow-visible hover-elevate", className)} data-testid={`card-bet-${bet.id}`}>
      <CardContent className="p-3 sm:p-4">
        <div className="flex items-start gap-3">
          {isAnonymous ? (
            <div className="w-8 h-8 rounded-full bg-blue-600/10 dark:bg-blue-500/20 flex items-center justify-center flex-shrink-0">
              <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
          ) : (
            <Avatar className="w-8 h-8 flex-shrink-0">
              <AvatarFallback className="text-xs font-medium bg-violet-600/10 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300">
                {getInitials(bet.username || bet.userAddress || "U")}
              </AvatarFallback>
            </Avatar>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                {isAnonymous ? (
                  <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                    Market Trade
                  </span>
                ) : (
                  <span className="text-sm font-medium truncate">
                    {bet.username || shortenAddress(bet.userAddress || "")}
                  </span>
                )}
                <Badge
                  variant="secondary"
                  className={cn(
                    "text-[10px] px-1.5 py-0 h-4 flex-shrink-0",
                    bet.platform === "polymarket"
                      ? "bg-violet-600/10 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                      : "bg-blue-600/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                  )}
                >
                  {bet.platform === "polymarket" ? "Polymarket" : "Kalshi"}
                </Badge>
              </div>
              <span className="text-[10px] text-muted-foreground flex-shrink-0 whitespace-nowrap">
                {formatTimestamp(bet.timestamp)}
              </span>
            </div>

            <p className="text-sm text-muted-foreground truncate mb-1.5" title={bet.marketTitle}>
              {bet.marketTitle}
            </p>

            <div className="flex items-center gap-2 flex-wrap">
              <div className={cn(
                "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-semibold",
                isYes 
                  ? "bg-chart-2/10 text-chart-2" 
                  : "bg-destructive/10 text-destructive"
              )}>
                {isYes ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                {bet.side.toUpperCase()}
              </div>

              <span className="font-mono text-sm font-semibold">
                ${formatAmount(bet.amount)}
              </span>

              <span className="font-mono text-xs text-muted-foreground">
                @{(bet.price * 100).toFixed(0)}c
              </span>

              {!isAnonymous && (
                <>
                  {bet.isFirstBet && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge className="text-[10px] px-1.5 py-0 h-4 bg-amber-500/90 text-white gap-0.5">
                          <Sparkles className="w-2.5 h-2.5" />
                          1st
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>This user's first bet on the platform</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                  {showClusterBadge && bet.clusterId && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-4 gap-0.5 border-orange-400/50 text-orange-600 dark:text-orange-400">
                          <Link2 className="w-2.5 h-2.5" />
                          Linked
                        </Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>This account is linked to other wallets</p>
                      </TooltipContent>
                    </Tooltip>
                  )}
                </>
              )}

              <a
                href={getPlatformUrl(bet.platform, bet.marketId, bet.marketSlug)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground hover:text-foreground ml-auto"
                data-testid={`link-view-market-${bet.id}`}
              >
                View
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function getInitials(name: string): string {
  if (name.startsWith("0x")) {
    return name.slice(2, 4).toUpperCase();
  }
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function shortenAddress(address: string): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function formatAmount(amount: number): string {
  if (amount >= 1000000) {
    return (amount / 1000000).toFixed(1) + "M";
  }
  if (amount >= 1000) {
    return (amount / 1000).toFixed(1) + "K";
  }
  return amount.toFixed(2);
}

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}
