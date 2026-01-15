import { useState } from "react";
import { Link } from "wouter";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Crown, Zap, Clock, Download, Network, History, Bell, Code } from "lucide-react";

type FeatureType = 
  | "freshAccounts" 
  | "csvExport" 
  | "clusterVisualization" 
  | "alertBacktesting" 
  | "unlimitedAlerts"
  | "apiAccess"
  | "realTimeFeed";

interface FeatureInfo {
  title: string;
  description: string;
  icon: typeof Crown;
}

const FEATURE_INFO: Record<FeatureType, FeatureInfo> = {
  freshAccounts: {
    title: "Fresh Accounts Filter",
    description: "Track accounts under 48 hours old—where the signal is strongest. Fresh accounts often reveal smart money patterns before anyone else catches on.",
    icon: Clock,
  },
  csvExport: {
    title: "CSV Export",
    description: "Export your bet feed data to CSV for deeper analysis. Build your own models, create custom reports, or integrate with other tools.",
    icon: Download,
  },
  clusterVisualization: {
    title: "Wallet Clustering",
    description: "Visualize linked wallets and detect coordinated betting. Identify when multiple accounts are controlled by the same entity.",
    icon: Network,
  },
  alertBacktesting: {
    title: "Alert Backtesting",
    description: "Test your alert conditions against historical data. See exactly how many signals you would have caught before going live.",
    icon: History,
  },
  unlimitedAlerts: {
    title: "Unlimited Alerts",
    description: "Create up to 50 custom alerts with compound conditions. Free accounts are limited to 3 alerts.",
    icon: Bell,
  },
  apiAccess: {
    title: "API Access",
    description: "Access the MarketPulse API to build your own integrations and automated trading strategies.",
    icon: Code,
  },
  realTimeFeed: {
    title: "Real-Time Bet Feed",
    description: "Get instant access to new bets as they happen. Free accounts have a 15-30 minute delay.",
    icon: Zap,
  },
};

interface UpgradePromptProps {
  feature: FeatureType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UpgradePrompt({ feature, open, onOpenChange }: UpgradePromptProps) {
  const info = FEATURE_INFO[feature];
  const Icon = info.icon;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="dialog-upgrade-prompt">
        <DialogHeader>
          <div className="flex items-center gap-3 mb-2">
            <div className="p-3 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20">
              <Icon className="w-6 h-6 text-amber-500" />
            </div>
            <DialogTitle className="text-xl">{info.title}</DialogTitle>
          </div>
          <DialogDescription className="text-base leading-relaxed">
            {info.description}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 p-4 rounded-lg bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-500/20">
          <div className="flex items-center gap-2 mb-2">
            <Crown className="w-5 h-5 text-amber-500" />
            <span className="font-semibold">MarketPulse Pro</span>
          </div>
          <ul className="text-sm text-muted-foreground space-y-1">
            <li>Fresh accounts filter (0-48h)</li>
            <li>Unlimited alerts</li>
            <li>CSV export & API access</li>
            <li>Wallet clustering visualization</li>
            <li>Alert backtesting</li>
            <li>Real-time bet feed</li>
          </ul>
        </div>

        <div className="flex gap-3 mt-4">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => onOpenChange(false)}
            data-testid="button-upgrade-cancel"
          >
            Maybe Later
          </Button>
          <Button
            asChild
            className="flex-1 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600"
            data-testid="button-upgrade-cta"
          >
            <Link href="/upgrade">
              <Crown className="w-4 h-4 mr-2" />
              Upgrade to Pro
            </Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

interface ProGateProps {
  feature: FeatureType;
  isPro: boolean;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function ProGate({ feature, isPro, children, fallback }: ProGateProps) {
  const [showUpgrade, setShowUpgrade] = useState(false);

  if (isPro) {
    return <>{children}</>;
  }

  return (
    <>
      <div onClick={() => setShowUpgrade(true)} className="cursor-pointer">
        {fallback || children}
      </div>
      <UpgradePrompt
        feature={feature}
        open={showUpgrade}
        onOpenChange={setShowUpgrade}
      />
    </>
  );
}

export function useUpgradePrompt() {
  const [upgradeFeature, setUpgradeFeature] = useState<FeatureType | null>(null);

  const showUpgradePrompt = (feature: FeatureType) => {
    setUpgradeFeature(feature);
  };

  const closeUpgradePrompt = () => {
    setUpgradeFeature(null);
  };

  const UpgradePromptComponent = upgradeFeature ? (
    <UpgradePrompt
      feature={upgradeFeature}
      open={true}
      onOpenChange={(open) => !open && closeUpgradePrompt()}
    />
  ) : null;

  return {
    showUpgradePrompt,
    closeUpgradePrompt,
    UpgradePromptComponent,
  };
}

export type { FeatureType };
