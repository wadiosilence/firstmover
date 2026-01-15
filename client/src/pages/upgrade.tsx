import { useEffect } from "react";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Crown, 
  Check, 
  Zap, 
  Clock, 
  Download, 
  Network, 
  History, 
  Bell, 
  Code, 
  ArrowLeft 
} from "lucide-react";
import { useSubscription } from "@/hooks/use-subscription";

const FREE_FEATURES = [
  { icon: Bell, text: "Up to 3 custom alerts" },
  { icon: Zap, text: "Bet feed with 15-30 min delay" },
  { icon: Bell, text: "Basic alert notifications" },
];

const PRO_FEATURES = [
  { icon: Clock, text: "Fresh accounts filter (0-48h)" },
  { icon: Bell, text: "Up to 50 custom alerts" },
  { icon: Zap, text: "Real-time bet feed" },
  { icon: Download, text: "CSV export" },
  { icon: Network, text: "Wallet clustering visualization" },
  { icon: History, text: "Alert backtesting" },
  { icon: Bell, text: "Email notifications" },
  { icon: Code, text: "API access" },
];

export default function Upgrade() {
  const { isPro, tier } = useSubscription();

  useEffect(() => {
    document.title = "Upgrade to Pro - MarketPulse";
    const metaDescription = document.querySelector('meta[name="description"]');
    if (metaDescription) {
      metaDescription.setAttribute("content", "Upgrade to MarketPulse Pro for fresh accounts filter, unlimited alerts, CSV export, wallet clustering, and more.");
    }
  }, []);

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6 max-w-4xl mx-auto" data-testid="page-upgrade">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild data-testid="button-back">
          <Link href="/">
            <ArrowLeft className="w-4 h-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Upgrade to Pro</h1>
          <p className="text-sm text-muted-foreground">
            Get access to all features and track smart money patterns
          </p>
        </div>
      </div>

      {isPro && (
        <Card className="bg-gradient-to-br from-amber-500/10 to-orange-500/10 border-amber-500/20">
          <CardContent className="p-4 flex items-center gap-3">
            <Crown className="w-6 h-6 text-amber-500" />
            <div>
              <span className="font-semibold">You're a Pro member!</span>
              <p className="text-sm text-muted-foreground">
                You have access to all MarketPulse features
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        <Card className={tier === "free" ? "ring-2 ring-primary" : ""}>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-lg">Free</CardTitle>
              {tier === "free" && <Badge>Current Plan</Badge>}
            </div>
            <div className="text-3xl font-bold mt-2">$0</div>
            <p className="text-sm text-muted-foreground">Forever free</p>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {FREE_FEATURES.map((feature, index) => (
                <li key={index} className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded-full bg-muted flex items-center justify-center">
                    <Check className="w-3 h-3" />
                  </div>
                  <span className="text-sm">{feature.text}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className={`relative ${tier === "pro" ? "ring-2 ring-amber-500" : ""}`}>
          <div className="absolute -top-3 left-1/2 -translate-x-1/2">
            <Badge className="bg-gradient-to-r from-amber-500 to-orange-500 text-white border-0">
              Most Popular
            </Badge>
          </div>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Crown className="w-5 h-5 text-amber-500" />
                Pro
              </CardTitle>
              {tier === "pro" && (
                <Badge className="bg-gradient-to-r from-amber-500 to-orange-500 text-white border-0">
                  Current Plan
                </Badge>
              )}
            </div>
            <div className="text-3xl font-bold mt-2">
              $29
              <span className="text-base font-normal text-muted-foreground">/mo</span>
            </div>
            <p className="text-sm text-muted-foreground">Full access to all features</p>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              {PRO_FEATURES.map((feature, index) => (
                <li key={index} className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded-full bg-amber-500/20 flex items-center justify-center">
                    <Check className="w-3 h-3 text-amber-500" />
                  </div>
                  <span className="text-sm">{feature.text}</span>
                </li>
              ))}
            </ul>

            {!isPro && (
              <Button
                className="w-full mt-6 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600"
                data-testid="button-subscribe-pro"
              >
                <Crown className="w-4 h-4 mr-2" />
                Subscribe to Pro
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-6">
          <h3 className="font-semibold mb-4">Frequently Asked Questions</h3>
          <div className="space-y-4">
            <div>
              <h4 className="font-medium">Can I cancel anytime?</h4>
              <p className="text-sm text-muted-foreground">
                Yes, you can cancel your subscription at any time. Your access will continue until the end of your billing period.
              </p>
            </div>
            <div>
              <h4 className="font-medium">What payment methods do you accept?</h4>
              <p className="text-sm text-muted-foreground">
                We accept all major credit cards and debit cards through our secure payment processor.
              </p>
            </div>
            <div>
              <h4 className="font-medium">Do you offer refunds?</h4>
              <p className="text-sm text-muted-foreground">
                We offer a 7-day money-back guarantee if you're not satisfied with your Pro subscription.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
