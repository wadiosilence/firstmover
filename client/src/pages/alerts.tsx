import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Bell, DollarSign, Users, TrendingUp } from "lucide-react";

export default function Alerts() {
  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-alerts">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Alerts</h1>
        <p className="text-sm text-muted-foreground">
          Set up notifications for betting activity that matches your criteria
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <DollarSign className="w-5 h-5 text-muted-foreground" />
              Large Bet Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Enable large bet alerts</Label>
                <span className="text-xs text-muted-foreground">
                  Get notified when a new account places a large bet
                </span>
              </div>
              <Switch data-testid="switch-large-bet-alerts" />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="min-amount">Minimum bet amount ($)</Label>
              <Input
                id="min-amount"
                type="number"
                placeholder="1000"
                data-testid="input-min-bet-amount"
              />
            </div>

            <Button data-testid="button-save-large-bet-alerts">
              Save Settings
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Users className="w-5 h-5 text-muted-foreground" />
              New User Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Enable new user alerts</Label>
                <span className="text-xs text-muted-foreground">
                  Get notified when a high-volume new account appears
                </span>
              </div>
              <Switch data-testid="switch-new-user-alerts" />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="min-volume">Minimum total volume ($)</Label>
              <Input
                id="min-volume"
                type="number"
                placeholder="5000"
                data-testid="input-min-user-volume"
              />
            </div>

            <Button data-testid="button-save-new-user-alerts">
              Save Settings
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <TrendingUp className="w-5 h-5 text-muted-foreground" />
              Market Alerts
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Enable market activity alerts</Label>
                <span className="text-xs text-muted-foreground">
                  Get notified when new accounts flood a specific market
                </span>
              </div>
              <Switch data-testid="switch-market-alerts" />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="bet-threshold">Minimum bets from new accounts</Label>
              <Input
                id="bet-threshold"
                type="number"
                placeholder="10"
                data-testid="input-market-bet-threshold"
              />
            </div>

            <Button data-testid="button-save-market-alerts">
              Save Settings
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Bell className="w-5 h-5 text-muted-foreground" />
              Notification Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Browser notifications</Label>
                <span className="text-xs text-muted-foreground">
                  Show desktop notifications
                </span>
              </div>
              <Switch data-testid="switch-browser-notifications" />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <Label>Sound alerts</Label>
                <span className="text-xs text-muted-foreground">
                  Play a sound when alerts trigger
                </span>
              </div>
              <Switch data-testid="switch-sound-alerts" />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Email notifications</Label>
              <Input
                id="email"
                type="email"
                placeholder="your@email.com"
                data-testid="input-email-notifications"
              />
            </div>

            <Button data-testid="button-save-notification-settings">
              Save Settings
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
