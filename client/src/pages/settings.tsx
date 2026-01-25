import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Settings as SettingsIcon, Eye, Clock, Database, Mail, Bell, Lock } from "lucide-react";
import { useSubscription } from "@/hooks/use-subscription";
import { useAuth } from "@/hooks/use-auth";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";

export default function Settings() {
  const { features, isGodMode } = useSubscription();
  const { user } = useAuth();
  const { toast } = useToast();
  
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(false);
  const [weeklyDigestEnabled, setWeeklyDigestEnabled] = useState(false);
  
  const canUseEmailNotifications = features?.emailNotifications || isGodMode;
  
  const { data: preferences, isLoading: prefsLoading } = useQuery<{
    emailAlertsEnabled: boolean;
    weeklyDigestEnabled: boolean;
  }>({
    queryKey: ["/api/user/preferences"],
    enabled: !!user,
  });
  
  useEffect(() => {
    if (preferences) {
      setEmailAlertsEnabled(preferences.emailAlertsEnabled);
      setWeeklyDigestEnabled(preferences.weeklyDigestEnabled);
    }
  }, [preferences]);
  
  const updatePreferences = useMutation({
    mutationFn: async (data: { emailAlertsEnabled?: boolean; weeklyDigestEnabled?: boolean }) => {
      return apiRequest("PATCH", "/api/user/preferences", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/user/preferences"] });
      toast({
        title: "Preferences saved",
        description: "Your notification preferences have been updated.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save preferences. Please try again.",
        variant: "destructive",
      });
    },
  });
  
  const handleEmailAlertsToggle = (checked: boolean) => {
    setEmailAlertsEnabled(checked);
    updatePreferences.mutate({ emailAlertsEnabled: checked });
  };
  
  const handleWeeklyDigestToggle = (checked: boolean) => {
    setWeeklyDigestEnabled(checked);
    updatePreferences.mutate({ weeklyDigestEnabled: checked });
  };
  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-settings">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure your tracker preferences
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Eye className="w-5 h-5 text-muted-foreground" />
              Display Settings
            </CardTitle>
            <CardDescription>
              Customize how data is displayed
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Compact view</Label>
                <span className="text-xs text-muted-foreground">
                  Show more items with less detail
                </span>
              </div>
              <Switch data-testid="switch-compact-view" />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Show USD amounts</Label>
                <span className="text-xs text-muted-foreground">
                  Display bet amounts in USD
                </span>
              </div>
              <Switch defaultChecked data-testid="switch-show-usd" />
            </div>

            <div className="flex flex-col gap-2">
              <Label>Date format</Label>
              <Select defaultValue="relative">
                <SelectTrigger data-testid="select-date-format">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="relative">Relative (2h ago)</SelectItem>
                  <SelectItem value="absolute">Absolute (Jan 6, 2:30 PM)</SelectItem>
                  <SelectItem value="iso">ISO (2026-01-06T14:30:00)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Clock className="w-5 h-5 text-muted-foreground" />
              Account Age Tracking
            </CardTitle>
            <CardDescription>
              Configure which accounts to track
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Minimum account age</Label>
              <Select defaultValue="1">
                <SelectTrigger data-testid="select-min-account-age">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">0 days (brand new)</SelectItem>
                  <SelectItem value="1">1 day</SelectItem>
                  <SelectItem value="3">3 days</SelectItem>
                  <SelectItem value="7">7 days</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label>Maximum account age</Label>
              <Select defaultValue="28">
                <SelectTrigger data-testid="select-max-account-age">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">7 days (1 week)</SelectItem>
                  <SelectItem value="14">14 days (2 weeks)</SelectItem>
                  <SelectItem value="21">21 days (3 weeks)</SelectItem>
                  <SelectItem value="28">28 days (4 weeks)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Auto-untrack old accounts</Label>
                <span className="text-xs text-muted-foreground">
                  Stop tracking users after max age
                </span>
              </div>
              <Switch defaultChecked data-testid="switch-auto-untrack" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Database className="w-5 h-5 text-muted-foreground" />
              Data & Refresh
            </CardTitle>
            <CardDescription>
              Configure data fetching behavior
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Auto-refresh interval</Label>
              <Select defaultValue="30">
                <SelectTrigger data-testid="select-refresh-interval">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">Every 10 seconds</SelectItem>
                  <SelectItem value="30">Every 30 seconds</SelectItem>
                  <SelectItem value="60">Every minute</SelectItem>
                  <SelectItem value="300">Every 5 minutes</SelectItem>
                  <SelectItem value="0">Manual only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Enable auto-refresh</Label>
                <span className="text-xs text-muted-foreground">
                  Automatically fetch new data
                </span>
              </div>
              <Switch defaultChecked data-testid="switch-auto-refresh" />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Cache data locally</Label>
                <span className="text-xs text-muted-foreground">
                  Store data for faster loading
                </span>
              </div>
              <Switch defaultChecked data-testid="switch-cache-data" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <SettingsIcon className="w-5 h-5 text-muted-foreground" />
              Platform Settings
            </CardTitle>
            <CardDescription>
              Configure platform connections
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Track Polymarket</Label>
                <span className="text-xs text-muted-foreground">
                  Fetch data from Polymarket
                </span>
              </div>
              <Switch defaultChecked data-testid="switch-track-polymarket" />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Track Kalshi</Label>
                <span className="text-xs text-muted-foreground">
                  Fetch data from Kalshi
                </span>
              </div>
              <Switch defaultChecked data-testid="switch-track-kalshi" />
            </div>

            <Button variant="outline" className="mt-2" data-testid="button-save-settings">
              Save All Settings
            </Button>
          </CardContent>
        </Card>

        <Card className={!canUseEmailNotifications ? "opacity-75" : ""}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Mail className="w-5 h-5 text-muted-foreground" />
              Email Notifications
              {!canUseEmailNotifications && (
                <Badge variant="secondary" className="ml-auto">
                  <Lock className="w-3 h-3 mr-1" />
                  Pro
                </Badge>
              )}
            </CardTitle>
            <CardDescription>
              {canUseEmailNotifications 
                ? "Get notified when your alerts are triggered"
                : "Upgrade to Pro to enable email notifications"
              }
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label className="flex items-center gap-2">
                  <Bell className="w-4 h-4" />
                  Alert notifications
                </Label>
                <span className="text-xs text-muted-foreground">
                  Email me when my alerts are triggered
                </span>
              </div>
              <Switch 
                checked={emailAlertsEnabled}
                onCheckedChange={handleEmailAlertsToggle}
                disabled={!canUseEmailNotifications || updatePreferences.isPending}
                data-testid="switch-email-alerts" 
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Weekly digest
                </Label>
                <span className="text-xs text-muted-foreground">
                  Receive a weekly summary of market activity
                </span>
              </div>
              <Switch 
                checked={weeklyDigestEnabled}
                onCheckedChange={handleWeeklyDigestToggle}
                disabled={!canUseEmailNotifications || updatePreferences.isPending}
                data-testid="switch-weekly-digest" 
              />
            </div>
            
            {user?.email && (
              <div className="text-xs text-muted-foreground border-t pt-3 mt-2">
                Emails will be sent to: <span className="font-medium">{user.email}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
