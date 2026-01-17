/**
 * @file client/src/pages/alerts.tsx
 * @description Alert management page for custom notification rules.
 * 
 * This page allows users to create and manage alerts that trigger
 * when bets matching specific criteria are detected. Features include:
 * - Create alerts with compound conditions (AND logic)
 * - Condition types: platform, category, account age, bet amount
 * - Alert backtesting against historical data (Pro feature)
 * - Notification feed showing triggered alerts
 * - Toggle alerts on/off
 * 
 * Free tier: 3 alerts max
 * Pro tier: 50 alerts max + backtesting
 */

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Bell, Plus, Trash2, Clock, DollarSign, TrendingUp, Zap, History, Loader2 } from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { isUnauthorizedError } from "@/lib/auth-utils";
import { formatDistanceToNow } from "date-fns";
import type { AlertWithConditions, AlertNotificationWithDetails, AlertConditionType, AlertComparator, Bet } from "@shared/schema";
import { ProBadge } from "@/components/pro-badge";
import { UpgradePrompt } from "@/components/upgrade-prompt";
import { useSubscription } from "@/hooks/use-subscription";

interface BacktestResult {
  matchCount: number;
  totalBets: number;
  totalVolume: number;
  avgBetSize: number;
  yesBets: number;
  noBets: number;
  matchingBets: Bet[];
}

interface ConditionInput {
  conditionType: AlertConditionType;
  comparator: AlertComparator;
  value: string;
}

const CONDITION_TYPE_LABELS: Record<AlertConditionType, string> = {
  platform: "Platform",
  category: "Category",
  accountAgeHours: "Account Age (hours)",
  betAmount: "Bet Amount ($)",
  marketId: "Market ID",
  userId: "User ID",
};

const COMPARATOR_LABELS: Record<AlertComparator, string> = {
  equals: "equals",
  notEquals: "not equals",
  lessThan: "less than",
  lessThanOrEqual: "at most",
  greaterThan: "greater than",
  greaterThanOrEqual: "at least",
};

function ConditionBadge({ condition }: { condition: { conditionType: AlertConditionType; comparator: AlertComparator; value: string } }) {
  const typeLabel = CONDITION_TYPE_LABELS[condition.conditionType];
  const comparatorLabel = COMPARATOR_LABELS[condition.comparator];
  
  let displayValue = condition.value;
  if (condition.conditionType === "betAmount") {
    displayValue = `$${Number(condition.value).toLocaleString()}`;
  } else if (condition.conditionType === "accountAgeHours") {
    displayValue = `${condition.value}h`;
  }
  
  return (
    <Badge variant="secondary" className="text-xs">
      {typeLabel} {comparatorLabel} {displayValue}
    </Badge>
  );
}

function AlertCard({ 
  alert, 
  onToggle, 
  onDelete,
  onBacktest,
  isToggling,
  isBacktesting,
  isPro,
  onShowBacktestUpgrade,
}: { 
  alert: AlertWithConditions; 
  onToggle: () => void;
  onDelete: () => void;
  onBacktest: () => void;
  isToggling: boolean;
  isBacktesting: boolean;
  isPro: boolean;
  onShowBacktestUpgrade: () => void;
}) {
  const { features } = useSubscription();
  
  const handleBacktest = () => {
    if (!features.alertBacktesting) {
      onShowBacktestUpgrade();
      return;
    }
    onBacktest();
  };

  return (
    <Card data-testid={`card-alert-${alert.id}`}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <Bell className="w-4 h-4 text-muted-foreground" />
              <h3 className="font-medium truncate">{alert.name}</h3>
              <Badge variant={alert.isActive ? "default" : "secondary"}>
                {alert.isActive ? "Active" : "Paused"}
              </Badge>
            </div>
            
            {alert.description && (
              <p className="text-sm text-muted-foreground mb-2">{alert.description}</p>
            )}
            
            <div className="flex flex-wrap gap-1.5 mt-2">
              {alert.conditions.map((condition, i) => (
                <ConditionBadge key={i} condition={condition} />
              ))}
            </div>
            
            {alert.createdAt && (
              <p className="text-xs text-muted-foreground mt-2">
                Created {formatDistanceToNow(new Date(alert.createdAt), { addSuffix: true })}
              </p>
            )}
          </div>
          
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleBacktest}
              disabled={isBacktesting}
              className="relative"
              data-testid={`button-backtest-alert-${alert.id}`}
            >
              {isBacktesting ? (
                <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
              ) : (
                <>
                  <History className="w-4 h-4 text-muted-foreground" />
                  {!isPro && (
                    <span className="absolute -top-1 -right-1">
                      <ProBadge />
                    </span>
                  )}
                </>
              )}
            </Button>
            <Switch 
              checked={alert.isActive ?? false}
              onCheckedChange={onToggle}
              disabled={isToggling}
              data-testid={`switch-alert-${alert.id}`}
            />
            <Button 
              variant="ghost" 
              size="icon"
              onClick={onDelete}
              data-testid={`button-delete-alert-${alert.id}`}
            >
              <Trash2 className="w-4 h-4 text-muted-foreground" />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function NotificationCard({ 
  notification, 
  onMarkRead 
}: { 
  notification: AlertNotificationWithDetails;
  onMarkRead: () => void;
}) {
  return (
    <Card data-testid={`card-notification-${notification.id}`}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
            <Zap className="w-4 h-4 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="font-medium">{notification.alert.name}</span>
              {!notification.isRead && (
                <Badge variant="destructive" className="text-xs">New</Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground mb-1">
              Bet of ${notification.bet.amount.toLocaleString()} on "{notification.bet.marketTitle}"
            </p>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {notification.triggeredAt && formatDistanceToNow(new Date(notification.triggeredAt), { addSuffix: true })}
                </span>
                <Badge variant="outline" className="text-xs">
                  {notification.bet.platform}
                </Badge>
              </div>
              {!notification.isRead && (
                <Button 
                  variant="ghost" 
                  size="sm"
                  onClick={onMarkRead}
                  data-testid={`button-mark-read-${notification.id}`}
                >
                  Mark as read
                </Button>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function CreateAlertDialog({ 
  onCreated, 
  currentAlertCount,
  maxAlerts,
  isPro,
  onShowUpgrade,
}: { 
  onCreated: () => void;
  currentAlertCount: number;
  maxAlerts: number;
  isPro: boolean;
  onShowUpgrade: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [conditions, setConditions] = useState<ConditionInput[]>([
    { conditionType: "accountAgeHours", comparator: "lessThanOrEqual", value: "48" }
  ]);
  const { toast } = useToast();
  
  const isAtLimit = !isPro && currentAlertCount >= maxAlerts;

  const createMutation = useMutation({
    mutationFn: async (data: { name: string; description: string; conditions: ConditionInput[] }) => {
      const response = await apiRequest("POST", "/api/alerts", data);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Alert created",
        description: "Your alert is now active and will trigger when conditions match",
      });
      setOpen(false);
      setName("");
      setDescription("");
      setConditions([{ conditionType: "accountAgeHours", comparator: "lessThanOrEqual", value: "48" }]);
      onCreated();
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Sign in required",
          description: "Please sign in to create alerts",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 1000);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to create alert",
        variant: "destructive",
      });
    },
  });

  const addCondition = () => {
    setConditions([...conditions, { conditionType: "betAmount", comparator: "greaterThanOrEqual", value: "1000" }]);
  };

  const removeCondition = (index: number) => {
    setConditions(conditions.filter((_, i) => i !== index));
  };

  const updateCondition = (index: number, updates: Partial<ConditionInput>) => {
    const newConditions = [...conditions];
    newConditions[index] = { ...newConditions[index], ...updates };
    setConditions(newConditions);
  };

  const applyPreset = (preset: string) => {
    switch (preset) {
      case "fresh-whale":
        setName("Fresh Account Whale");
        setDescription("Accounts under 48 hours old making bets over $10K");
        setConditions([
          { conditionType: "accountAgeHours", comparator: "lessThanOrEqual", value: "48" },
          { conditionType: "betAmount", comparator: "greaterThanOrEqual", value: "10000" }
        ]);
        break;
      case "politics":
        setName("Politics Fresh Money");
        setDescription("New accounts betting on political markets");
        setConditions([
          { conditionType: "accountAgeHours", comparator: "lessThanOrEqual", value: "72" },
          { conditionType: "category", comparator: "equals", value: "Politics" }
        ]);
        break;
      case "crypto":
        setName("Crypto Big Bet");
        setDescription("Large crypto market bets from any account");
        setConditions([
          { conditionType: "category", comparator: "equals", value: "Crypto" },
          { conditionType: "betAmount", comparator: "greaterThanOrEqual", value: "5000" }
        ]);
        break;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || conditions.length === 0) return;
    
    if (isAtLimit) {
      onShowUpgrade();
      return;
    }
    
    createMutation.mutate({ name, description, conditions });
  };

  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen && isAtLimit) {
      onShowUpgrade();
      return;
    }
    setOpen(isOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button data-testid="button-create-alert">
          <Plus className="w-4 h-4 mr-2" />
          Create Alert
          {!isPro && (
            <span className="ml-2 text-xs text-muted-foreground">
              ({currentAlertCount}/{maxAlerts})
            </span>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create New Alert</DialogTitle>
          <DialogDescription>
            Set up compound conditions to catch smart money patterns
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-4">
          <div className="flex flex-wrap gap-2 mb-2">
            <span className="text-sm text-muted-foreground">Quick presets:</span>
            <Button type="button" variant="outline" size="sm" onClick={() => applyPreset("fresh-whale")} data-testid="button-preset-fresh-whale">
              Fresh Whale
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => applyPreset("politics")} data-testid="button-preset-politics">
              Politics
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => applyPreset("crypto")} data-testid="button-preset-crypto">
              Crypto
            </Button>
          </div>
          
          <div className="flex flex-col gap-2">
            <Label htmlFor="alert-name">Alert Name</Label>
            <Input
              id="alert-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Fresh Account Whale"
              required
              data-testid="input-alert-name"
            />
          </div>
          
          <div className="flex flex-col gap-2">
            <Label htmlFor="alert-description">Description (optional)</Label>
            <Input
              id="alert-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what this alert catches"
              data-testid="input-alert-description"
            />
          </div>
          
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <Label>Conditions (all must match)</Label>
              <Button type="button" variant="outline" size="sm" onClick={addCondition} data-testid="button-add-condition">
                <Plus className="w-3 h-3 mr-1" />
                Add
              </Button>
            </div>
            
            {conditions.map((condition, index) => (
              <Card key={index} className="p-3">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <Select
                      value={condition.conditionType}
                      onValueChange={(value) => updateCondition(index, { conditionType: value as AlertConditionType })}
                    >
                      <SelectTrigger className="w-[160px]" data-testid={`select-condition-type-${index}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="accountAgeHours">Account Age (h)</SelectItem>
                        <SelectItem value="betAmount">Bet Amount ($)</SelectItem>
                        <SelectItem value="platform">Platform</SelectItem>
                        <SelectItem value="category">Category</SelectItem>
                      </SelectContent>
                    </Select>
                    
                    <Select
                      value={condition.comparator}
                      onValueChange={(value) => updateCondition(index, { comparator: value as AlertComparator })}
                    >
                      <SelectTrigger className="w-[120px]" data-testid={`select-comparator-${index}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {condition.conditionType === "platform" || condition.conditionType === "category" ? (
                          <>
                            <SelectItem value="equals">equals</SelectItem>
                            <SelectItem value="notEquals">not equals</SelectItem>
                          </>
                        ) : (
                          <>
                            <SelectItem value="lessThan">less than</SelectItem>
                            <SelectItem value="lessThanOrEqual">at most</SelectItem>
                            <SelectItem value="greaterThan">greater than</SelectItem>
                            <SelectItem value="greaterThanOrEqual">at least</SelectItem>
                            <SelectItem value="equals">equals</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                    
                    {condition.conditionType === "platform" ? (
                      <Select
                        value={condition.value}
                        onValueChange={(value) => updateCondition(index, { value })}
                      >
                        <SelectTrigger className="flex-1" data-testid={`select-value-${index}`}>
                          <SelectValue placeholder="Select platform" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="polymarket">Polymarket</SelectItem>
                          <SelectItem value="kalshi">Kalshi</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : condition.conditionType === "category" ? (
                      <Select
                        value={condition.value}
                        onValueChange={(value) => updateCondition(index, { value })}
                      >
                        <SelectTrigger className="flex-1" data-testid={`select-value-${index}`}>
                          <SelectValue placeholder="Select category" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Politics">Politics</SelectItem>
                          <SelectItem value="Crypto">Crypto</SelectItem>
                          <SelectItem value="Economics">Economics</SelectItem>
                          <SelectItem value="Tech">Tech</SelectItem>
                          <SelectItem value="Sports">Sports</SelectItem>
                          <SelectItem value="Finance">Finance</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        type="number"
                        value={condition.value}
                        onChange={(e) => updateCondition(index, { value: e.target.value })}
                        className="flex-1"
                        data-testid={`input-value-${index}`}
                      />
                    )}
                    
                    {conditions.length > 1 && (
                      <Button 
                        type="button"
                        variant="ghost" 
                        size="icon"
                        onClick={() => removeCondition(index)}
                        data-testid={`button-remove-condition-${index}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
          
          <div className="flex flex-wrap gap-1 mt-2">
            <span className="text-sm text-muted-foreground mr-2">Preview:</span>
            {conditions.map((c, i) => (
              <ConditionBadge key={i} condition={c} />
            ))}
          </div>
          
          <Button 
            type="submit" 
            className="mt-2"
            disabled={!name.trim() || conditions.length === 0 || createMutation.isPending}
            data-testid="button-submit-alert"
          >
            {createMutation.isPending ? "Creating..." : "Create Alert"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Alerts() {
  const { isPro, features, isReady } = useSubscription();
  const [activeTab, setActiveTab] = useState("alerts");
  const [backtestResult, setBacktestResult] = useState<BacktestResult | null>(null);
  const [backtestAlertId, setBacktestAlertId] = useState<string | null>(null);
  const [backtestDialogOpen, setBacktestDialogOpen] = useState(false);
  const [showBacktestUpgrade, setShowBacktestUpgrade] = useState(false);
  const [showAlertsLimitUpgrade, setShowAlertsLimitUpgrade] = useState(false);
  const { toast } = useToast();

  const { data: alerts, isLoading: alertsLoading, refetch: refetchAlerts } = useQuery<AlertWithConditions[]>({
    queryKey: ["/api/alerts"],
  });

  const { data: notifications, isLoading: notificationsLoading } = useQuery<AlertNotificationWithDetails[]>({
    queryKey: ["/api/alert-notifications"],
  });

  const backtestMutation = useMutation({
    mutationFn: async (alertId: string) => {
      const response = await apiRequest("POST", `/api/alerts/${alertId}/backtest`);
      return response.json();
    },
    onSuccess: (data: BacktestResult) => {
      setBacktestResult(data);
      setBacktestDialogOpen(true);
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Sign in required",
          description: "Please sign in to backtest alerts",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 1000);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to backtest alert",
        variant: "destructive",
      });
    },
  });

  const handleBacktest = (alertId: string) => {
    setBacktestAlertId(alertId);
    backtestMutation.mutate(alertId);
  };

  const toggleMutation = useMutation({
    mutationFn: async (alertId: string) => {
      const response = await apiRequest("POST", `/api/alerts/${alertId}/toggle`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Sign in required",
          description: "Please sign in to manage alerts",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 1000);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to toggle alert",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (alertId: string) => {
      await apiRequest("DELETE", `/api/alerts/${alertId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/alerts"] });
      toast({
        title: "Alert deleted",
        description: "The alert has been removed",
      });
    },
    onError: (error: Error) => {
      if (isUnauthorizedError(error)) {
        toast({
          title: "Sign in required",
          description: "Please sign in to manage alerts",
          variant: "destructive",
        });
        setTimeout(() => {
          window.location.href = "/api/login";
        }, 1000);
        return;
      }
      toast({
        title: "Error",
        description: "Failed to delete alert",
        variant: "destructive",
      });
    },
  });

  const markReadMutation = useMutation({
    mutationFn: async (notificationId: string) => {
      const response = await apiRequest("PATCH", `/api/alert-notifications/${notificationId}/read`);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/alert-notifications"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to mark notification as read",
        variant: "destructive",
      });
    },
  });

  const unreadCount = notifications?.filter(n => !n.isRead).length || 0;

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-alerts">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Alerts</h1>
          <p className="text-sm text-muted-foreground">
            Create compound alerts to catch smart money patterns
          </p>
        </div>
        
        <CreateAlertDialog 
          onCreated={() => refetchAlerts()}
          currentAlertCount={alerts?.length || 0}
          maxAlerts={features.maxAlerts}
          isPro={isPro}
          onShowUpgrade={() => setShowAlertsLimitUpgrade(true)}
        />
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="alerts" className="gap-2" data-testid="tab-alerts">
            <Bell className="w-4 h-4" />
            My Alerts
          </TabsTrigger>
          <TabsTrigger value="notifications" className="gap-2" data-testid="tab-notifications">
            <Zap className="w-4 h-4" />
            Triggered
            {unreadCount > 0 && (
              <Badge variant="destructive" className="ml-1 h-5 px-1.5">
                {unreadCount}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="alerts" className="mt-4">
          <ScrollArea className="h-[calc(100vh-280px)]">
            <div className="flex flex-col gap-3 pr-4">
              {alertsLoading ? (
                <>
                  {[...Array(3)].map((_, i) => (
                    <Card key={i}>
                      <CardContent className="p-4">
                        <Skeleton className="h-24" />
                      </CardContent>
                    </Card>
                  ))}
                </>
              ) : alerts && alerts.length > 0 ? (
                alerts.map((alert) => (
                  <AlertCard
                    key={alert.id}
                    alert={alert}
                    onToggle={() => toggleMutation.mutate(alert.id)}
                    onDelete={() => deleteMutation.mutate(alert.id)}
                    onBacktest={() => handleBacktest(alert.id)}
                    isToggling={toggleMutation.isPending}
                    isBacktesting={backtestMutation.isPending && backtestAlertId === alert.id}
                    isPro={isPro}
                    onShowBacktestUpgrade={() => setShowBacktestUpgrade(true)}
                  />
                ))
              ) : (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                    <Bell className="w-12 h-12 text-muted-foreground/50 mb-4" />
                    <p className="text-muted-foreground">No alerts yet</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Create your first alert to catch smart money patterns
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="notifications" className="mt-4">
          <ScrollArea className="h-[calc(100vh-280px)]">
            <div className="flex flex-col gap-3 pr-4">
              {notificationsLoading ? (
                <>
                  {[...Array(3)].map((_, i) => (
                    <Card key={i}>
                      <CardContent className="p-4">
                        <Skeleton className="h-20" />
                      </CardContent>
                    </Card>
                  ))}
                </>
              ) : notifications && notifications.length > 0 ? (
                notifications.map((notification) => (
                  <NotificationCard 
                    key={notification.id} 
                    notification={notification}
                    onMarkRead={() => markReadMutation.mutate(notification.id)}
                  />
                ))
              ) : (
                <Card>
                  <CardContent className="flex flex-col items-center justify-center py-16 text-center">
                    <Zap className="w-12 h-12 text-muted-foreground/50 mb-4" />
                    <p className="text-muted-foreground">No triggered alerts yet</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      When your alert conditions match a bet, you'll see it here
                    </p>
                  </CardContent>
                </Card>
              )}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>

      <Dialog open={backtestDialogOpen} onOpenChange={setBacktestDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="w-5 h-5" />
              Backtest Results
            </DialogTitle>
            <DialogDescription>
              Results from testing this alert against historical data
            </DialogDescription>
          </DialogHeader>
          
          {backtestResult && (
            <div className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <Card>
                  <CardContent className="p-3">
                    <div className="text-2xl font-bold font-mono text-primary">
                      {backtestResult.matchCount}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Matching Bets
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3">
                    <div className="text-2xl font-bold font-mono">
                      {((backtestResult.matchCount / backtestResult.totalBets) * 100).toFixed(1)}%
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Match Rate
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3">
                    <div className="text-2xl font-bold font-mono">
                      ${backtestResult.totalVolume.toLocaleString()}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Total Volume
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3">
                    <div className="text-2xl font-bold font-mono">
                      ${backtestResult.avgBetSize.toLocaleString()}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Avg Bet Size
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-chart-2" />
                  <span className="text-sm font-medium">{backtestResult.yesBets} YES</span>
                </div>
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-chart-4 rotate-180" />
                  <span className="text-sm font-medium">{backtestResult.noBets} NO</span>
                </div>
              </div>

              {backtestResult.matchingBets.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium mb-2">Sample Matches</h4>
                  <ScrollArea className="h-48">
                    <div className="space-y-2">
                      {backtestResult.matchingBets.map((bet) => (
                        <Card key={bet.id}>
                          <CardContent className="p-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <div className="text-sm font-medium truncate">
                                  {bet.marketTitle}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {bet.username} · {bet.platform}
                                </div>
                              </div>
                              <div className="text-right">
                                <Badge variant={bet.side === "YES" ? "default" : "secondary"}>
                                  {bet.side}
                                </Badge>
                                <div className="text-sm font-mono mt-1">
                                  ${bet.amount.toLocaleString()}
                                </div>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              )}

              <Button
                className="w-full"
                onClick={() => setBacktestDialogOpen(false)}
                data-testid="button-close-backtest"
              >
                Close
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <UpgradePrompt
        feature="alertBacktesting"
        open={showBacktestUpgrade}
        onOpenChange={setShowBacktestUpgrade}
      />
      <UpgradePrompt
        feature="unlimitedAlerts"
        open={showAlertsLimitUpgrade}
        onOpenChange={setShowAlertsLimitUpgrade}
      />
    </div>
  );
}
