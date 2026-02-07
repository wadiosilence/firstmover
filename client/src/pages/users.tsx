/**
 * @file client/src/pages/users.tsx
 * @description Tracked users page for monitoring prediction market accounts.
 * 
 * This page displays new prediction market accounts being tracked,
 * allowing users to follow specific accounts. Features include:
 * - Search users by address or username
 * - Filter by platform (Polymarket, Kalshi, or all)
 * - Tabs for viewing all users vs followed users only
 * - Follow/unfollow functionality with authentication
 * - User stats: total bets, volume, open positions
 * 
 * Users with accounts 1-28 days old are tracked for analysis.
 */

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { UserCard } from "@/components/user-card";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Search, Users, UserCheck, UserPlus, Zap } from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/auth-utils";
import type { TrackedUser, Platform } from "@shared/schema";

export default function UsersPage() {
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [activeTab, setActiveTab] = useState("all");
  const { toast } = useToast();

  const queryString = new URLSearchParams({ platform }).toString();

  const { data: users, isLoading } = useQuery<TrackedUser[]>({
    queryKey: [`/api/users?${queryString}`],
  });

  const followMutation = useMutation({
    mutationFn: async (userId: string) => {
      const response = await apiRequest("POST", `/api/users/${userId}/follow`);
      return response.json();
    },
    onSuccess: (data: TrackedUser) => {
      queryClient.invalidateQueries({ 
        predicate: (query) => {
          const key = query.queryKey[0];
          return typeof key === 'string' && key.startsWith('/api/users');
        }
      });
      toast({
        title: data.isFollowed ? "User followed" : "User unfollowed",
        description: data.isFollowed 
          ? "You'll now see their bets in your feed"
          : "Removed from your followed list",
      });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Sign in required",
          description: "Please sign in to follow users",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 1000);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to update follow status",
        variant: "destructive",
      });
    },
  });

  const filteredUsers = users?.filter((user) => {
    let matches = true;

    if (search) {
      const searchLower = search.toLowerCase();
      matches =
        user.username?.toLowerCase().includes(searchLower) ||
        user.address.toLowerCase().includes(searchLower);
    }

    if (activeTab === "followed") {
      matches = matches && user.isFollowed === true;
    } else if (activeTab === "fresh") {
      matches = matches && (user.accountAgeHours !== null && user.accountAgeHours !== undefined && user.accountAgeHours <= 48);
    } else if (activeTab === "new") {
      matches = matches && (user.accountAgeDays || 0) <= 7;
    }

    return matches;
  });

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-users">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">New Users</h1>
        <p className="text-sm text-muted-foreground">
          Track betting activity from recently created accounts (1-4 weeks)
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by username or address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
            data-testid="input-search-users"
          />
        </div>

        <Select
          value={platform}
          onValueChange={(value) => setPlatform(value as Platform | "all")}
        >
          <SelectTrigger className="w-[140px]" data-testid="select-user-platform">
            <SelectValue placeholder="Platform" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Platforms</SelectItem>
            <SelectItem value="polymarket">Polymarket</SelectItem>
            <SelectItem value="kalshi">Kalshi</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="all" className="gap-2" data-testid="tab-all-users">
            <Users className="w-4 h-4" />
            All Users
          </TabsTrigger>
          <TabsTrigger value="fresh" className="gap-2" data-testid="tab-fresh-users">
            <Zap className="w-4 h-4" />
            Fresh (0-48h)
          </TabsTrigger>
          <TabsTrigger value="followed" className="gap-2" data-testid="tab-followed-users">
            <UserCheck className="w-4 h-4" />
            Following
          </TabsTrigger>
          <TabsTrigger value="new" className="gap-2" data-testid="tab-new-users">
            <UserPlus className="w-4 h-4" />
            Newest (1-7d)
          </TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="mt-4">
          <ScrollArea className="h-[calc(100vh-320px)]">
            <div className="flex flex-col gap-3 pr-4">
              {isLoading ? (
                <>
                  {[...Array(8)].map((_, i) => (
                    <Card key={i}>
                      <CardContent className="p-4">
                        <Skeleton className="h-28" />
                      </CardContent>
                    </Card>
                  ))}
                </>
              ) : filteredUsers && filteredUsers.length > 0 ? (
                filteredUsers.map((user) => (
                  <UserCard
                    key={user.id}
                    user={user}
                    onFollow={(userId) => followMutation.mutate(userId)}
                  />
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center max-w-md mx-auto">
                  <Users className="w-12 h-12 text-muted-foreground/50 mb-4" />
                  <p className="text-muted-foreground font-medium">
                    {activeTab === "followed"
                      ? "No followed users yet"
                      : "No tracked users yet"}
                  </p>
                  <p className="text-sm text-muted-foreground mt-2">
                    {activeTab === "followed"
                      ? "Follow users from the All Users tab to see them here"
                      : "User tracking requires authenticated API access to identify individual traders. During beta, Kalshi trades are anonymous and Polymarket trades require an API key. User data will populate as API integrations expand."}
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
