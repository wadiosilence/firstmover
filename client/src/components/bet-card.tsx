import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ArrowUpRight, ArrowDownRight, Clock, ExternalLink, Sparkles, Link2 } from "lucide-react";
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
  const isYes = bet.side === "YES";
  const accountAgeLabel = getAccountAgeLabel(bet.accountAgeDays || 0);

  return (
    <Card className={cn("overflow-visible hover-elevate", className)}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <Avatar className="w-10 h-10">
            <AvatarFallback className="text-xs font-medium bg-muted">
              {getInitials(bet.username || bet.userAddress || "U")}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-sm truncate">
                {bet.username || shortenAddress(bet.userAddress || "")}
              </span>
              <Badge variant="secondary" className="text-xs">
                {accountAgeLabel}
              </Badge>
              <Badge
                className={cn(
                  "text-xs text-white",
                  bet.platform === "polymarket"
                    ? "bg-violet-600 hover:bg-violet-700"
                    : "bg-blue-600 hover:bg-blue-700"
                )}
              >
                {bet.platform === "polymarket" ? "Polymarket" : "Kalshi"}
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
                    <p>This is the user's first bet on the platform</p>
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
            </div>

            <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
              {bet.marketTitle}
            </p>

            <div className="flex items-center gap-4 mt-3 flex-wrap">
              <div className="flex items-center gap-1">
                {isYes ? (
                  <ArrowUpRight className="w-4 h-4 text-chart-2" />
                ) : (
                  <ArrowDownRight className="w-4 h-4 text-destructive" />
                )}
                <span
                  className={cn(
                    "font-medium text-sm",
                    isYes ? "text-chart-2" : "text-destructive"
                  )}
                >
                  {bet.side}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">Amount:</span>
                <span className="font-mono font-medium text-sm">
                  ${formatAmount(bet.amount)}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">@</span>
                <span className="font-mono font-medium text-sm">
                  {(bet.price * 100).toFixed(0)}¢
                </span>
              </div>

              <div className="flex items-center gap-1 ml-auto text-muted-foreground">
                <Clock className="w-3 h-3" />
                <span className="text-xs">{formatTimestamp(bet.timestamp)}</span>
              </div>
            </div>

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
