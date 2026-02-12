import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { TrendingUp, TrendingDown, BarChart3, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Market } from "@shared/schema";

function getPlatformUrl(market: Market): string {
  if (market.platform === "polymarket") {
    const slug = market.slug || market.id.replace(/^pm-/, "");
    return `https://polymarket.com/event/${slug}?via=wade-burrell-yvat`;
  }
  const ticker = market.id.replace(/^ks-/, "");
  return `https://kalshi.com/markets/${ticker}`;
}

interface MarketCardProps {
  market: Market;
  onClick?: () => void;
  className?: string;
}

export function MarketCard({ market, onClick, className }: MarketCardProps) {
  const yesPercent = market.yesPrice * 100;
  const isHighProbability = yesPercent > 70;
  const isLowProbability = yesPercent < 30;

  return (
    <Card
      className={cn("overflow-visible hover-elevate cursor-pointer", className)}
      onClick={onClick}
      data-testid={`card-market-${market.id}`}
    >
      <CardContent className="p-4">
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              {market.category && (
                <Badge variant="secondary" className="text-xs">
                  {market.category}
                </Badge>
              )}
              <Badge
                className={cn(
                  "text-xs text-white",
                  market.platform === "polymarket"
                    ? "bg-violet-600 hover:bg-violet-700"
                    : "bg-blue-600 hover:bg-blue-700"
                )}
              >
                {market.platform === "polymarket" ? "Polymarket" : "Kalshi"}
              </Badge>
            </div>

            <div className="flex items-center gap-1">
              <BarChart3 className="w-3 h-3 text-muted-foreground" />
              <span className="font-mono text-xs text-muted-foreground">
                ${formatVolume(market.volume || 0)}
              </span>
            </div>
          </div>

          <h3 className="font-medium text-sm leading-snug line-clamp-2">
            {market.title}
          </h3>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {isHighProbability ? (
                  <TrendingUp className="w-4 h-4 text-chart-2" />
                ) : isLowProbability ? (
                  <TrendingDown className="w-4 h-4 text-destructive" />
                ) : (
                  <TrendingUp className="w-4 h-4 text-muted-foreground" />
                )}
                <span className="text-xs text-muted-foreground">YES</span>
              </div>
              <span
                className={cn(
                  "font-mono font-bold text-lg",
                  isHighProbability
                    ? "text-chart-2"
                    : isLowProbability
                    ? "text-destructive"
                    : "text-foreground"
                )}
              >
                {yesPercent.toFixed(0)}¢
              </span>
            </div>

            <Progress
              value={yesPercent}
              className="h-2"
            />

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>NO: {(100 - yesPercent).toFixed(0)}¢</span>
              {market.endDate && (
                <span>Ends: {formatDate(market.endDate)}</span>
              )}
            </div>

            <a
              href={getPlatformUrl(market)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground mt-2"
              data-testid={`link-view-market-${market.id}`}
            >
              View on {market.platform === "polymarket" ? "Polymarket" : "Kalshi"}
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </CardContent>
    </Card>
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

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}
