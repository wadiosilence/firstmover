import { useState, useMemo } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Network,
  Users,
  DollarSign,
  Clock,
  Target,
  Timer,
  CircleDollarSign,
  ChevronRight,
  X,
  Crown,
  Lock,
} from "lucide-react";
import type { WalletClusterWithMembers, TrackedUser } from "@shared/schema";
import { useSubscription } from "@/hooks/use-subscription";

function ClusterNode({
  cluster,
  isSelected,
  onClick,
}: {
  cluster: WalletClusterWithMembers;
  isSelected: boolean;
  onClick: () => void;
}) {
  const memberCount = cluster.memberCount ?? 0;
  const confidenceScore = cluster.confidenceScore ?? 0;
  const size = Math.max(60, Math.min(120, 40 + memberCount * 15));
  const confidenceColor =
    confidenceScore >= 0.8
      ? "bg-chart-2"
      : confidenceScore >= 0.5
      ? "bg-chart-3"
      : "bg-chart-4";

  return (
    <button
      onClick={onClick}
      className={`absolute transition-all duration-200 rounded-full flex flex-col items-center justify-center hover-elevate cursor-pointer border-2 ${
        isSelected
          ? "border-primary ring-2 ring-primary/20"
          : "border-border/50"
      } bg-card`}
      style={{
        width: size,
        height: size,
      }}
      data-testid={`cluster-node-${cluster.id}`}
    >
      <div className={`w-3 h-3 rounded-full ${confidenceColor} mb-1`} />
      <span className="text-xs font-medium text-foreground">
        {cluster.memberCount}
      </span>
      <span className="text-[10px] text-muted-foreground">wallets</span>
    </button>
  );
}

function ClusterDetails({
  cluster,
  onClose,
}: {
  cluster: WalletClusterWithMembers;
  onClose: () => void;
}) {
  const confidenceScore = cluster.confidenceScore ?? 0;
  const signals = [];
  if (cluster.sharedMarkets) signals.push({ icon: Target, label: "Shared Markets" });
  if (cluster.similarTiming) signals.push({ icon: Timer, label: "Similar Timing" });
  if (cluster.similarAmounts) signals.push({ icon: CircleDollarSign, label: "Similar Amounts" });

  return (
    <Card className="absolute right-4 top-4 w-80 z-10 shadow-lg" data-testid="cluster-details-panel">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base font-semibold">
            {cluster.name || `Cluster ${cluster.id.slice(0, 6)}`}
          </CardTitle>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-7 w-7"
            data-testid="button-close-cluster-details"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex items-center gap-2 p-2 rounded-md bg-muted/50">
            <Users className="w-4 h-4 text-muted-foreground" />
            <div>
              <div className="text-sm font-medium">{cluster.memberCount}</div>
              <div className="text-xs text-muted-foreground">Members</div>
            </div>
          </div>
          <div className="flex items-center gap-2 p-2 rounded-md bg-muted/50">
            <DollarSign className="w-4 h-4 text-muted-foreground" />
            <div>
              <div className="text-sm font-medium font-mono">
                ${(cluster.totalVolume ?? 0).toLocaleString()}
              </div>
              <div className="text-xs text-muted-foreground">Volume</div>
            </div>
          </div>
        </div>

        <div>
          <div className="text-sm font-medium mb-2">Confidence Score</div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  confidenceScore >= 0.8
                    ? "bg-chart-2"
                    : confidenceScore >= 0.5
                    ? "bg-chart-3"
                    : "bg-chart-4"
                }`}
                style={{ width: `${confidenceScore * 100}%` }}
              />
            </div>
            <span className="text-sm font-mono">
              {(confidenceScore * 100).toFixed(0)}%
            </span>
          </div>
        </div>

        <div>
          <div className="text-sm font-medium mb-2">Behavioral Signals</div>
          <div className="flex flex-wrap gap-1">
            {signals.length > 0 ? (
              signals.map(({ icon: Icon, label }) => (
                <Badge key={label} variant="secondary" className="text-xs">
                  <Icon className="w-3 h-3 mr-1" />
                  {label}
                </Badge>
              ))
            ) : (
              <span className="text-sm text-muted-foreground">No signals detected</span>
            )}
          </div>
        </div>

        <div>
          <div className="text-sm font-medium mb-2">Linked Wallets</div>
          <ScrollArea className="h-32">
            <div className="space-y-2">
              {cluster.members.map((member: TrackedUser) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between p-2 rounded-md bg-muted/50"
                  data-testid={`cluster-member-${member.id}`}
                >
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center">
                      <span className="text-xs font-medium text-primary">
                        {(member.username ?? "?").charAt(0).toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-medium">{member.username ?? "Unknown"}</div>
                      <div className="text-xs text-muted-foreground">
                        {member.accountAgeHours !== null && member.accountAgeHours !== undefined && member.accountAgeHours <= 48
                          ? `${member.accountAgeHours}h old`
                          : `${member.accountAgeDays}d old`}
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-mono text-muted-foreground">
                    ${(member.totalVolume ?? 0).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </div>
      </CardContent>
    </Card>
  );
}

function ProUpgradeOverlay() {
  return (
    <div 
      className="absolute inset-0 z-20 flex items-center justify-center bg-background/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-overlay-title"
    >
      <div 
        className="flex flex-col items-center gap-4 p-8 text-center max-w-md"
        tabIndex={-1}
      >
        <div className="p-4 rounded-full bg-gradient-to-br from-amber-500/20 to-orange-500/20">
          <Lock className="w-8 h-8 text-amber-500" aria-hidden="true" />
        </div>
        <h3 id="upgrade-overlay-title" className="text-xl font-semibold">Wallet Clustering is a Pro Feature</h3>
        <p className="text-muted-foreground">
          Visualize linked wallets and detect coordinated betting patterns. Identify when multiple accounts are controlled by the same entity.
        </p>
        <div className="p-4 rounded-lg bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-500/20 w-full">
          <div className="flex items-center gap-2 mb-2">
            <Crown className="w-5 h-5 text-amber-500" aria-hidden="true" />
            <span className="font-semibold">First Mover Pro includes:</span>
          </div>
          <ul className="text-sm text-muted-foreground space-y-1 text-left">
            <li>Wallet clustering visualization</li>
            <li>Fresh accounts filter (0-48h)</li>
            <li>Unlimited alerts & CSV export</li>
            <li>Alert backtesting</li>
          </ul>
        </div>
        <Button
          asChild
          className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600"
          data-testid="button-upgrade-clusters"
        >
          <Link href="/upgrade">
            <Crown className="w-4 h-4 mr-2" />
            Upgrade to Pro
          </Link>
        </Button>
      </div>
    </div>
  );
}

export default function Clusters() {
  const { isPro, features, isReady } = useSubscription();
  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);

  const { data: clusters, isLoading } = useQuery<WalletClusterWithMembers[]>({
    queryKey: ["/api/clusters"],
  });

  const selectedCluster = useMemo(() => {
    if (!selectedClusterId || !clusters) return null;
    return clusters.find((c) => c.id === selectedClusterId) || null;
  }, [selectedClusterId, clusters]);

  const nodePositions = useMemo(() => {
    if (!clusters) return [];
    const positions: { x: number; y: number }[] = [];
    const centerX = 400;
    const centerY = 250;
    const radius = 150;

    clusters.forEach((_, index) => {
      const angle = (index / clusters.length) * 2 * Math.PI - Math.PI / 2;
      positions.push({
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle),
      });
    });

    return positions;
  }, [clusters]);

  const stats = useMemo(() => {
    if (!clusters || clusters.length === 0) {
      return { total: 0, avgMembers: 0, avgConfidence: 0, totalVolume: 0 };
    }
    const total = clusters.length;
    const avgMembers = clusters.reduce((sum, c) => sum + (c.memberCount ?? 0), 0) / total;
    const avgConfidence = clusters.reduce((sum, c) => sum + (c.confidenceScore ?? 0), 0) / total;
    const totalVolume = clusters.reduce((sum, c) => sum + (c.totalVolume ?? 0), 0);
    return { total, avgMembers, avgConfidence, totalVolume };
  }, [clusters]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-clusters">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-[500px]" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-clusters">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Wallet Clusters</h1>
          <Badge variant="secondary" className="text-xs">
            <Network className="w-3 h-3 mr-1" />
            {stats.total} clusters
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          Linked accounts detected through behavioral patterns
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-primary/10">
                <Network className="w-5 h-5 text-primary" />
              </div>
              <div>
                <div className="text-2xl font-semibold font-mono">{stats.total}</div>
                <div className="text-xs text-muted-foreground">Total Clusters</div>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-chart-2/10">
                <Users className="w-5 h-5 text-chart-2" />
              </div>
              <div>
                <div className="text-2xl font-semibold font-mono">
                  {stats.avgMembers.toFixed(1)}
                </div>
                <div className="text-xs text-muted-foreground">Avg Members</div>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-chart-3/10">
                <Clock className="w-5 h-5 text-chart-3" />
              </div>
              <div>
                <div className="text-2xl font-semibold font-mono">
                  {(stats.avgConfidence * 100).toFixed(0)}%
                </div>
                <div className="text-xs text-muted-foreground">Avg Confidence</div>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-md bg-chart-4/10">
                <DollarSign className="w-5 h-5 text-chart-4" />
              </div>
              <div>
                <div className="text-2xl font-semibold font-mono">
                  ${stats.totalVolume.toLocaleString()}
                </div>
                <div className="text-xs text-muted-foreground">Total Volume</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="relative overflow-hidden">
        {isReady && !features.clusterVisualization && <ProUpgradeOverlay />}
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Cluster Graph</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div
            className={`relative w-full h-[500px] bg-muted/20 ${isReady && !features.clusterVisualization ? "blur-sm pointer-events-none" : ""}`}
            data-testid="cluster-graph-container"
          >
            {clusters && clusters.length > 0 ? (
              <>
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 800 500"
                >
                  {clusters.map((cluster, i) => {
                    const pos = nodePositions[i];
                    return (
                      <line
                        key={cluster.id}
                        x1={400}
                        y1={250}
                        x2={pos.x}
                        y2={pos.y}
                        stroke="currentColor"
                        strokeOpacity={0.1}
                        strokeWidth={1}
                      />
                    );
                  })}
                </svg>

                <div
                  className="absolute w-16 h-16 rounded-full bg-primary/20 border-2 border-primary flex items-center justify-center"
                  style={{ left: 400 - 32, top: 250 - 32 }}
                >
                  <Network className="w-6 h-6 text-primary" />
                </div>

                {clusters.map((cluster, i) => {
                  const pos = nodePositions[i];
                  const clusterMemberCount = cluster.memberCount ?? 0;
                  const size = Math.max(60, Math.min(120, 40 + clusterMemberCount * 15));
                  return (
                    <div
                      key={cluster.id}
                      style={{
                        left: pos.x - size / 2,
                        top: pos.y - size / 2,
                      }}
                      className="absolute"
                    >
                      <ClusterNode
                        cluster={cluster}
                        isSelected={selectedClusterId === cluster.id}
                        onClick={() =>
                          setSelectedClusterId(
                            selectedClusterId === cluster.id ? null : cluster.id
                          )
                        }
                      />
                    </div>
                  );
                })}

                {selectedCluster && (
                  <ClusterDetails
                    cluster={selectedCluster}
                    onClose={() => setSelectedClusterId(null)}
                  />
                )}
              </>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center max-w-md mx-auto px-4">
                <Network className="w-12 h-12 text-muted-foreground/50 mb-4" />
                <p className="text-muted-foreground font-medium">No clusters detected yet</p>
                <p className="text-sm text-muted-foreground mt-2">
                  Wallet clustering requires user-level data to identify linked accounts through shared betting patterns. During beta, trades are anonymous so clustering is not yet available. This feature will activate as user-level API access is added.
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {clusters && clusters.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">All Clusters</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-64">
              <div className="space-y-2">
                {clusters.map((cluster) => (
                  <button
                    key={cluster.id}
                    onClick={() => setSelectedClusterId(cluster.id)}
                    className={`w-full flex items-center justify-between p-3 rounded-md hover-elevate transition-colors ${
                      selectedClusterId === cluster.id
                        ? "bg-primary/10"
                        : "bg-muted/50"
                    }`}
                    data-testid={`cluster-list-item-${cluster.id}`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-3 h-3 rounded-full ${
                          (cluster.confidenceScore ?? 0) >= 0.8
                            ? "bg-chart-2"
                            : (cluster.confidenceScore ?? 0) >= 0.5
                            ? "bg-chart-3"
                            : "bg-chart-4"
                        }`}
                      />
                      <div className="text-left">
                        <div className="text-sm font-medium">
                          {cluster.name || `Cluster ${cluster.id.slice(0, 6)}`}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {cluster.memberCount ?? 0} members · $
                          {(cluster.totalVolume ?? 0).toLocaleString()} volume
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  </button>
                ))}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
