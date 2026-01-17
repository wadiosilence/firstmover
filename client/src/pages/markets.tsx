/**
 * @file client/src/pages/markets.tsx
 * @description Prediction markets browsing page.
 * 
 * This page displays available prediction markets from Polymarket
 * and Kalshi. Features include:
 * - Search by market title or category
 * - Filter by platform (Polymarket, Kalshi, or all)
 * - Filter by category (Politics, Sports, etc.)
 * - Sort by volume, price, or newest
 * - Real-time refresh capability
 * 
 * Market cards display price, volume, and status information.
 */

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MarketCard } from "@/components/market-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Search, TrendingUp, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Market, Platform } from "@shared/schema";

const categories = [
  "All",
  "Politics",
  "Sports",
  "Economics",
  "Tech",
  "Entertainment",
  "Science",
];

export default function Markets() {
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [category, setCategory] = useState("All");
  const [sortBy, setSortBy] = useState<"volume" | "price" | "newest">("volume");

  const queryString = new URLSearchParams({
    platform,
    category,
    sort: sortBy,
  }).toString();

  const {
    data: markets,
    isLoading,
    isRefetching,
    refetch,
  } = useQuery<Market[]>({
    queryKey: [`/api/markets?${queryString}`],
  });

  const filteredMarkets = markets?.filter((market) => {
    if (search) {
      const searchLower = search.toLowerCase();
      return (
        market.title.toLowerCase().includes(searchLower) ||
        market.category?.toLowerCase().includes(searchLower)
      );
    }
    return true;
  });

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-markets">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Markets</h1>
        <p className="text-sm text-muted-foreground">
          Browse active prediction markets on Polymarket and Kalshi
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search markets..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            data-testid="input-search-markets"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Select
            value={platform}
            onValueChange={(value) => setPlatform(value as Platform | "all")}
          >
            <SelectTrigger className="w-[140px]" data-testid="select-market-platform">
              <SelectValue placeholder="Platform" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Platforms</SelectItem>
              <SelectItem value="polymarket">Polymarket</SelectItem>
              <SelectItem value="kalshi">Kalshi</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={sortBy}
            onValueChange={(value) =>
              setSortBy(value as "volume" | "price" | "newest")
            }
          >
            <SelectTrigger className="w-[120px]" data-testid="select-market-sort">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="volume">Volume</SelectItem>
              <SelectItem value="price">Price</SelectItem>
              <SelectItem value="newest">Newest</SelectItem>
            </SelectContent>
          </Select>

          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="gap-2"
            data-testid="button-refresh-markets"
          >
            <RefreshCw
              className={cn("w-4 h-4", isRefetching && "animate-spin")}
            />
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {categories.map((cat) => (
          <Badge
            key={cat}
            variant={category === cat ? "default" : "outline"}
            className={cn(
              "cursor-pointer toggle-elevate",
              category === cat && "toggle-elevated"
            )}
            onClick={() => setCategory(cat)}
            data-testid={`badge-category-${cat.toLowerCase()}`}
          >
            {cat}
          </Badge>
        ))}
      </div>

      <ScrollArea className="h-[calc(100vh-320px)]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pr-4">
          {isLoading ? (
            <>
              {[...Array(9)].map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-4">
                    <Skeleton className="h-32" />
                  </CardContent>
                </Card>
              ))}
            </>
          ) : filteredMarkets && filteredMarkets.length > 0 ? (
            filteredMarkets.map((market) => (
              <MarketCard key={market.id} market={market} />
            ))
          ) : (
            <div className="col-span-full flex flex-col items-center justify-center py-16 text-center">
              <TrendingUp className="w-12 h-12 text-muted-foreground/50 mb-4" />
              <p className="text-muted-foreground">No markets found</p>
              <p className="text-sm text-muted-foreground mt-1">
                Try adjusting your search or filters
              </p>
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
