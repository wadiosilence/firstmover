import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { RefreshCw, Filter, X, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FilterOptions, Platform } from "@shared/schema";
import { ProBadge } from "@/components/pro-badge";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { useSubscription } from "@/hooks/use-subscription";

interface FilterPanelProps {
  filters: FilterOptions;
  onFiltersChange: (filters: FilterOptions) => void;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  className?: string;
}

export function FilterPanel({
  filters,
  onFiltersChange,
  onRefresh,
  isRefreshing,
  className,
}: FilterPanelProps) {
  const { isPro, isReady, features } = useSubscription();
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);

  const hasActiveFilters =
    filters.platform !== "all" ||
    filters.accountAgeMin > 1 ||
    filters.accountAgeMax < 28 ||
    filters.minBetSize > 0 ||
    filters.accountAgeHoursMax !== undefined;
    
  const isFreshAccountsActive = filters.accountAgeHoursMax === 48;

  const resetFilters = () => {
    onFiltersChange({
      platform: "all",
      accountAgeMin: 1,
      accountAgeMax: 28,
      accountAgeHoursMax: undefined,
      minBetSize: 0,
      sortBy: "timestamp",
      sortOrder: "desc",
    });
  };
  
  const toggleFreshAccounts = () => {
    if (isReady && !isPro) {
      setShowUpgradePrompt(true);
      return;
    }
    if (isFreshAccountsActive) {
      onFiltersChange({
        ...filters,
        accountAgeMin: 1,
        accountAgeMax: 28,
        accountAgeHoursMax: undefined,
      });
    } else {
      onFiltersChange({
        ...filters,
        accountAgeMin: 0,
        accountAgeMax: 2,
        accountAgeHoursMax: 48,
      });
    }
  };

  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 bg-card rounded-md border border-card-border",
        className
      )}
    >
      <div className="flex items-center gap-2">
        <Filter className="w-4 h-4 text-muted-foreground" />
        <span className="text-sm font-medium">Filters</span>
        {hasActiveFilters && (
          <Button
            size="sm"
            variant="ghost"
            onClick={resetFilters}
            className="gap-1 text-xs"
            data-testid="button-clear-filters"
          >
            <X className="w-3 h-3" />
            Clear
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 flex-1">
        <div className="relative">
          <Button
            size="sm"
            variant={isFreshAccountsActive ? "default" : "outline"}
            onClick={toggleFreshAccounts}
            className="gap-1.5"
            data-testid="button-fresh-accounts"
          >
            <Zap className="w-3.5 h-3.5" />
            Fresh (0-48h)
            {isReady && !isPro && <ProBadge className="ml-1" />}
          </Button>
        </div>
        <UpgradePrompt
          feature="freshAccounts"
          open={showUpgradePrompt}
          onOpenChange={setShowUpgradePrompt}
        />
        
        <Select
          value={filters.platform}
          onValueChange={(value) =>
            onFiltersChange({ ...filters, platform: value as Platform | "all" })
          }
        >
          <SelectTrigger className="w-[140px]" data-testid="select-platform">
            <SelectValue placeholder="Platform" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Platforms</SelectItem>
            <SelectItem value="polymarket">Polymarket</SelectItem>
            <SelectItem value="kalshi">Kalshi</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            Account Age:
          </span>
          <div className="flex items-center gap-2">
            <Select
              value={String(filters.accountAgeMin)}
              onValueChange={(value) =>
                onFiltersChange({ ...filters, accountAgeMin: Number(value) })
              }
            >
              <SelectTrigger className="w-[80px]" data-testid="select-age-min">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">0 days</SelectItem>
                <SelectItem value="1">1 day</SelectItem>
                <SelectItem value="7">7 days</SelectItem>
                <SelectItem value="14">14 days</SelectItem>
                <SelectItem value="21">21 days</SelectItem>
              </SelectContent>
            </Select>
            <span className="text-xs text-muted-foreground">-</span>
            <Select
              value={String(filters.accountAgeMax)}
              onValueChange={(value) =>
                onFiltersChange({ ...filters, accountAgeMax: Number(value) })
              }
            >
              <SelectTrigger className="w-[80px]" data-testid="select-age-max">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7">7 days</SelectItem>
                <SelectItem value="14">14 days</SelectItem>
                <SelectItem value="21">21 days</SelectItem>
                <SelectItem value="28">28 days</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            Min Bet:
          </span>
          <Select
            value={String(filters.minBetSize)}
            onValueChange={(value) =>
              onFiltersChange({ ...filters, minBetSize: Number(value) })
            }
          >
            <SelectTrigger className="w-[100px]" data-testid="select-min-bet">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Any</SelectItem>
              <SelectItem value="100">$100+</SelectItem>
              <SelectItem value="500">$500+</SelectItem>
              <SelectItem value="1000">$1K+</SelectItem>
              <SelectItem value="5000">$5K+</SelectItem>
              <SelectItem value="10000">$10K+</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Select
          value={filters.sortBy}
          onValueChange={(value) =>
            onFiltersChange({
              ...filters,
              sortBy: value as FilterOptions["sortBy"],
            })
          }
        >
          <SelectTrigger className="w-[120px]" data-testid="select-sort">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="timestamp">Recent</SelectItem>
            <SelectItem value="amount">Amount</SelectItem>
            <SelectItem value="accountAge">Account Age</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {onRefresh && (
        <Button
          size="sm"
          variant="outline"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="gap-2"
          data-testid="button-refresh"
        >
          <RefreshCw
            className={cn("w-4 h-4", isRefreshing && "animate-spin")}
          />
          Refresh
        </Button>
      )}
    </div>
  );
}
