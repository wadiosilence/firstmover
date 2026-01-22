import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Bell, Users, BarChart3, Zap, Shield, TrendingUp } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="First Mover" className="h-10 w-10 object-contain" />
            <span style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-2xl font-bold tracking-tight">FirstMover</span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild data-testid="button-login-nav">
              <a href="/api/login">Start Tracking Free</a>
            </Button>
          </div>
        </div>
      </nav>

      <main className="pt-16 flex-1">
        <section className="container mx-auto px-4 py-24 md:py-32">
          <div className="mx-auto max-w-4xl text-center">
            <h1 style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
              Track Smart Money on{" "}
              <span className="text-primary">Prediction Markets</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
              New accounts placing large bets often signal informed trading. FirstMover monitors Polymarket and Kalshi automatically, surfacing patterns and alerting you when fresh accounts make big moves.
            </p>
            <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Button size="lg" asChild data-testid="button-login-hero">
                <a href="/api/login">Start Tracking Free</a>
              </Button>
            </div>
            <div className="mt-4">
              <a 
                href="/login" 
                className="text-sm text-muted-foreground hover:text-foreground transition-colors"
                data-testid="link-beta-login"
              >
                Beta Access Login
              </a>
            </div>
          </div>
        </section>

        {/* Email Capture Section */}
        <section className="container mx-auto px-4 py-16">
          <div className="mx-auto max-w-xl text-center">
            <h2 style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-2xl font-bold mb-4">
              Get notified when we launch
            </h2>
            <p className="text-muted-foreground mb-8">
              Join our waitlist to be the first to know when we open up access.
            </p>
            {/* Mailchimp Form Container - Replace inner content with embed code */}
            <div 
              id="mailchimp-form-container" 
              className="bg-card border border-border rounded-lg p-6"
              data-testid="container-mailchimp-form"
            >
              <p className="text-sm text-muted-foreground">
                [Mailchimp embedded form will be placed here]
              </p>
            </div>
          </div>
        </section>

        <section className="container mx-auto px-4 py-16">
          <div className="mx-auto max-w-5xl">
            <h2 style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-center text-2xl font-bold mb-4">
              Why Track New Accounts?
            </h2>
            <p className="text-center text-muted-foreground mb-12">
              Every bet is on-chain, but spotting patterns takes time. FirstMover takes care of this for you.
            </p>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              <Card className="hover-elevate">
                <CardContent className="pt-6">
                  <Zap className="h-10 w-10 text-primary mb-4" />
                  <h3 className="font-semibold text-lg mb-2">Fresh Account Signal</h3>
                  <p className="text-sm text-muted-foreground">
                    New accounts placing large bets often signal informed trading. 
                    Track accounts under 48 hours old making their first big moves.
                  </p>
                </CardContent>
              </Card>
              
              <Card className="hover-elevate">
                <CardContent className="pt-6">
                  <Bell className="h-10 w-10 text-primary mb-4" />
                  <h3 className="font-semibold text-lg mb-2">Smart Alerts</h3>
                  <p className="text-sm text-muted-foreground">
                    Set custom alerts: "Notify me when accounts under 24 hours old place bets over $10K on political markets." Get signals without constant monitoring.
                  </p>
                </CardContent>
              </Card>
              
              <Card className="hover-elevate">
                <CardContent className="pt-6">
                  <Users className="h-10 w-10 text-primary mb-4" />
                  <h3 className="font-semibold text-lg mb-2">Follow Traders</h3>
                  <p className="text-sm text-muted-foreground">
                    Track specific accounts across platforms. Get notified when 
                    traders you follow make new positions.
                  </p>
                </CardContent>
              </Card>
              
              <Card className="hover-elevate">
                <CardContent className="pt-6">
                  <BarChart3 className="h-10 w-10 text-primary mb-4" />
                  <h3 className="font-semibold text-lg mb-2">Real-Time Feed</h3>
                  <p className="text-sm text-muted-foreground">
                    Live bet feed from Polymarket and Kalshi with filters for 
                    account age, bet size, and market category.
                  </p>
                </CardContent>
              </Card>
              
              <Card className="hover-elevate">
                <CardContent className="pt-6">
                  <TrendingUp className="h-10 w-10 text-primary mb-4" />
                  <h3 className="font-semibold text-lg mb-2">Market Intelligence</h3>
                  <p className="text-sm text-muted-foreground">
                    See which markets are attracting fresh account activity. Spot emerging trends before they move the odds.
                  </p>
                </CardContent>
              </Card>
              
              <Card className="hover-elevate">
                <CardContent className="pt-6">
                  <Shield className="h-10 w-10 text-primary mb-4" />
                  <h3 className="font-semibold text-lg mb-2">Multi-Platform</h3>
                  <p className="text-sm text-muted-foreground">
                    Track activity across Polymarket and Kalshi from one dashboard. 
                    Compare signals across platforms.
                  </p>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        <section className="container mx-auto px-4 py-16 text-center">
          <h2 style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-2xl font-bold mb-4">Ready to find the signal?</h2>
          <p className="text-muted-foreground mb-8">
            Join traders using fresh account tracking to stay ahead of market moves.
          </p>
          <Button size="lg" asChild data-testid="button-login-cta">
            <a href="/api/login">Start Tracking Free</a>
          </Button>
        </section>
      </main>

      <footer className="border-t border-border py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p className="mb-2">
            <a href="/privacy" className="hover:text-foreground transition-colors" data-testid="link-privacy">Privacy Policy</a>
          </p>
          <p className="text-xs text-muted-foreground/70">
            © 2026 Hyde & Larkin Ventures, LLC
          </p>
        </div>
      </footer>
    </div>
  );
}
