import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { UserPlus, UserCheck, TrendingUp, DollarSign, Layers, Calendar, Link2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TrackedUser } from "@shared/schema";

interface UserCardProps {
  user: TrackedUser;
  onFollow?: (userId: string) => void;
  className?: string;
}

export function UserCard({ user, onFollow, className }: UserCardProps) {
  const accountAgeLabel = getAccountAgeLabel(user.accountAgeDays || 0);

  return (
    <Card className={cn("overflow-visible", className)}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <Avatar className="w-12 h-12">
            <AvatarFallback className="text-sm font-medium bg-muted">
              {getInitials(user.username || user.address)}
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-sm">
                  {user.username || shortenAddress(user.address)}
                </span>
                <Badge variant="secondary" className="text-xs">
                  {accountAgeLabel}
                </Badge>
                <Badge
                  className={cn(
                    "text-xs text-white",
                    user.platform === "polymarket"
                      ? "bg-violet-600 hover:bg-violet-700"
                      : "bg-blue-600 hover:bg-blue-700"
                  )}
                >
                  {user.platform === "polymarket" ? "Polymarket" : "Kalshi"}
                </Badge>
                {user.firstBetId && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Badge className="text-xs bg-amber-500/90 hover:bg-amber-600 text-white gap-1">
                        <Sparkles className="w-3 h-3" />
                        First Bet: ${formatVolume(user.firstBetAmount || 0)}
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>First bet was ${formatVolume(user.firstBetAmount || 0)}</p>
                    </TooltipContent>
                  </Tooltip>
                )}
                {user.clusterId && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Badge variant="outline" className="text-xs gap-1 border-orange-400/50 text-orange-600 dark:text-orange-400">
                        <Link2 className="w-3 h-3" />
                        Linked Wallet
                      </Badge>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>This account is linked to other wallets in a cluster</p>
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>

              <Button
                size="sm"
                variant={user.isFollowed ? "secondary" : "default"}
                onClick={() => onFollow?.(user.id)}
                className="gap-1"
                data-testid={`button-follow-${user.id}`}
              >
                {user.isFollowed ? (
                  <>
                    <UserCheck className="w-3 h-3" />
                    Following
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3 h-3" />
                    Follow
                  </>
                )}
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-7 h-7 rounded-md bg-muted">
                  <TrendingUp className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <div className="flex flex-col">
                  <span className="font-mono font-medium text-sm">
                    {user.totalBets || 0}
                  </span>
                  <span className="text-xs text-muted-foreground">Bets</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-7 h-7 rounded-md bg-muted">
                  <DollarSign className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <div className="flex flex-col">
                  <span className="font-mono font-medium text-sm">
                    ${formatVolume(user.totalVolume || 0)}
                  </span>
                  <span className="text-xs text-muted-foreground">Volume</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-7 h-7 rounded-md bg-muted">
                  <Layers className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <div className="flex flex-col">
                  <span className="font-mono font-medium text-sm">
                    {user.openPositions ?? 0}
                  </span>
                  <span className="text-xs text-muted-foreground">Open Pos.</span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center justify-center w-7 h-7 rounded-md bg-muted">
                  <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <div className="flex flex-col">
                  <span className="font-mono font-medium text-sm">
                    {user.accountAgeDays || 0}d
                  </span>
                  <span className="text-xs text-muted-foreground">Age</span>
                </div>
              </div>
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

function getAccountAgeLabel(days: number): string {
  if (days <= 7) return "1-7 days";
  if (days <= 14) return "8-14 days";
  if (days <= 21) return "15-21 days";
  return "22-28 days";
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
