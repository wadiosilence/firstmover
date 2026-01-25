import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ArrowUpRight, ArrowDownRight, Clock, ExternalLink, Sparkles, Link2, BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Bet } from "@shared/schema";

function getPlatformUrl(platform: string, marketId: string, marketSlug?: string | null): string {
  if (platform === "polymarket") {
    return `https://polymarket.com/event/${marketSlug || marketId}`;
  }
  return `https://kalshi.com/markets/${marketId}`;
}

interface BetCardProps {
  bet: Bet;
  className?: string;
  showClusterBadge?: boolean;
}

export function BetCard({ bet, className, showClusterBadge = true }: BetCardProps) {
  const isYes = bet.side.toUpperCase() === "YES";
  // Only treat as anonymous if userId is explicitly ks-anonymous (allows future Kalshi user tracking)
  const isAnonymous = bet.userId === "ks-anonymous";
  const accountAgeLabel = getAccountAgeLabel(bet.accountAgeDays || 0);

  return (
    <Card className={cn("overflow-visible hover-elevate", className)}>
      <CardContent className="p-4">
        <div className="flex gap-3">
          {/* Left: Avatar or Activity Icon */}
          {isAnonymous ? (
            <div className="w-10 h-10 rounded-full bg-blue-600/10 dark:bg-blue-500/20 flex items-center justify-center flex-shrink-0">
              <BarChart3 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
          ) : (
            <Avatar className="w-10 h-10 flex-shrink-0">
              <AvatarFallback className="text-xs font-medium bg-violet-600/10 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300">
                {getInitials(bet.username || bet.userAddress || "U")}
              </AvatarFallback>
            </Avatar>
          )}

          {/* Main Content */}
          <div className="flex-1 min-w-0">
            {/* Row 1: User/Trade Type + Platform */}
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 min-w-0">
                {isAnonymous ? (
                  <span className="font-medium text-sm text-blue-600 dark:text-blue-400">
                    Anonymous Trade
                  </span>
                ) : (
                  <span className="font-medium text-sm truncate">
                    {bet.username || shortenAddress(bet.userAddress || "")}
                  </span>
                )}
                <Badge
                  variant="secondary"
                  className={cn(
                    "text-xs flex-shrink-0",
                    bet.platform === "polymarket"
                      ? "bg-violet-600/10 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                      : "bg-blue-600/10 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300"
                  )}
                >
                  {bet.platform === "polymarket" ? "Polymarket" : "Kalshi"}
                </Badge>
              </div>
              <div className="flex items-center gap-1 text-muted-foreground flex-shrink-0">
                <Clock className="w-3 h-3" />
                <span className="text-xs">{formatTimestamp(bet.timestamp)}</span>
              </div>
            </div>

            {/* Row 2: Market Title */}
            <p className="text-sm text-muted-foreground line-clamp-2 mb-2">
              {bet.marketTitle}
            </p>

            {/* Row 3: Bet Details */}
            <div className="flex items-center gap-3 flex-wrap">
              {/* Side indicator */}
              <div className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded-md text-sm font-medium",
                isYes 
                  ? "bg-chart-2/10 text-chart-2" 
                  : "bg-destructive/10 text-destructive"
              )}>
                {isYes ? (
                  <ArrowUpRight className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5" />
                )}
                {bet.side.toUpperCase()}
              </div>

              {/* Amount */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Amt:</span>
                <span className="font-mono font-semibold text-sm">
                  ${formatAmount(bet.amount)}
                </span>
              </div>

              {/* Price */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-muted-foreground">@</span>
                <span className="font-mono font-medium text-sm">
                  {(bet.price * 100).toFixed(0)}¢
                </span>
              </div>

              {/* Badges - only show for non-anonymous */}
              {!isAnonymous && (
                <>
                  <Badge variant="outline" className="text-xs">
                    {accountAgeLabel}
                  </Badge>
                  {bet.isFirstBet && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge className="text-xs bg-amber-500/90 hover:bg-amber-600 text-white gap-1">
                          <Sparkles className="w-3 h-3" />
                          First Bet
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
                        <Badge variant="outline" className="text-xs gap-1 border-orange-400/50 text-orange-600 dark:text-orange-400">
                          <Link2 className="w-3 h-3" />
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
            </div>

            {/* Row 4: External Link */}
            <a
              href={getPlatformUrl(bet.platform, bet.marketId, bet.marketSlug)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mt-2"
              data-testid={`link-view-market-${bet.id}`}
            >
              View on {bet.platform === "polymarket" ? "Polymarket" : "Kalshi"}
              <ExternalLink className="w-3 h-3" />
            </a>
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

function getAccountAgeLabel(days: number): string {
  if (days <= 7) return "1-7 days";
  if (days <= 14) return "8-14 days";
  if (days <= 21) return "15-21 days";
  return "22-28 days";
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
