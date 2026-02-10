import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Bell, Users, BarChart3, Zap, Shield, TrendingUp, Check } from "lucide-react";
import { SiX } from "react-icons/si";
import { ThemeToggle } from "@/components/theme-toggle";

export default function Landing() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [emailError, setEmailError] = useState("");

  const validateEmail = (email: string) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    if (!validateEmail(email)) {
      setEmailError("Please enter a valid email address");
      return;
    }
    
    setEmailError("");
    setIsSubmitting(true);
    
    // Build Mailchimp JSONP URL with all form data
    // This is the "Landing Page" form with tag 3271511 for analytics segmentation
    const baseUrl = "https://firstmover.us7.list-manage.com/subscribe/post-json";
    const params = new URLSearchParams({
      u: "819512222103b304769f83f40",
      id: "fbe20263b0",
      f_id: "00fbc6e1f0",
      EMAIL: email,
      FNAME: firstName,
      tags: "3271511",
      c: "mailchimpCallback"
    });
    
    // Use JSONP for cross-origin Mailchimp submission
    const callbackName = `mailchimpCallback_${Date.now()}`;
    (window as unknown as Record<string, unknown>)[callbackName] = (response: { result: string; msg: string }) => {
      setIsSubmitting(false);
      if (response.result === "success" || response.msg?.includes("already subscribed")) {
        setIsSubmitted(true);
      } else {
        setEmailError(response.msg || "Subscription failed. Please try again.");
      }
      // Cleanup
      delete (window as unknown as Record<string, unknown>)[callbackName];
      const script = document.getElementById(callbackName);
      if (script) script.remove();
    };
    
    // Update params with unique callback name
    params.set("c", callbackName);
    
    // Create and inject JSONP script
    const script = document.createElement("script");
    script.id = callbackName;
    script.src = `${baseUrl}?${params.toString()}`;
    script.onerror = () => {
      setIsSubmitting(false);
      setEmailError("Network error. Please try again.");
      delete (window as unknown as Record<string, unknown>)[callbackName];
    };
    document.body.appendChild(script);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="First Mover" className="h-10 w-10 object-contain" />
            <span style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-2xl font-bold tracking-tight">FirstMover</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" asChild>
              <a
                href="https://x.com/getfirstmover"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="link-x-header"
              >
                <SiX className="w-4 h-4" />
              </a>
            </Button>
            <ThemeToggle />
            <Button asChild data-testid="button-login-nav">
              <a href="/early-access">Join Waitlist</a>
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
                <a href="/early-access">Join the Waitlist</a>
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
              Join the Waitlist
            </h2>
            <p className="text-muted-foreground mb-8">
              Be the first to know when we launch. Get notified for early access.
            </p>
            {/* Mailchimp Signup Form */}
            <div 
              className="bg-card border border-border rounded-lg p-6"
              data-testid="form-mailchimp"
            >
              {isSubmitted ? (
                <div className="text-center py-4" data-testid="success-message">
                  <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
                    <Check className="h-6 w-6 text-primary" />
                  </div>
                  <h3 
                    style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} 
                    className="text-xl font-bold mb-2"
                  >
                    You're on the list
                  </h3>
                  <p className="text-muted-foreground">
                    Check your email for confirmation.
                  </p>
                </div>
              ) : (
                <form 
                  onSubmit={handleSubmit}
                  className="space-y-4"
                >
                  <div className="space-y-2">
                    <label htmlFor="mce-FNAME" className="text-sm font-medium text-foreground">
                      First Name
                    </label>
                    <input 
                      type="text" 
                      id="mce-FNAME"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                      placeholder="Your first name"
                      data-testid="input-fname"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <label htmlFor="mce-EMAIL" className="text-sm font-medium text-foreground">
                      Email Address <span className="text-destructive">*</span>
                    </label>
                    <input 
                      type="email" 
                      id="mce-EMAIL" 
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailError) setEmailError("");
                      }}
                      className={`flex h-9 w-full rounded-md border ${emailError ? 'border-destructive' : 'border-input'} bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50`}
                      placeholder="you@example.com"
                      data-testid="input-email"
                    />
                    {emailError && (
                      <p className="text-sm text-destructive">{emailError}</p>
                    )}
                  </div>
                  
                  <Button 
                    type="submit" 
                    className="w-full"
                    disabled={isSubmitting}
                    data-testid="button-subscribe"
                  >
                    {isSubmitting ? "Joining..." : "Join Waitlist"}
                  </Button>
                </form>
              )}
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
            <a href="/early-access">Join the Waitlist</a>
          </Button>
        </section>
      </main>

      <footer className="border-t border-border py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p className="mb-2">
            <a href="/privacy" className="hover:text-foreground transition-colors" data-testid="link-privacy">Privacy Policy</a>
          </p>
          <p className="mb-2">
            <a href="mailto:Founder@firstmover.co" className="hover:text-foreground transition-colors" data-testid="link-contact-landing">Contact us: Founder@firstmover.co</a>
          </p>
          <p className="mb-2">
            <a
              href="https://x.com/getfirstmover"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5"
              data-testid="link-x-footer"
            >
              <SiX className="w-3 h-3" />
              @getfirstmover
            </a>
          </p>
          <p className="text-xs text-muted-foreground/70">
            © 2026 Hyde & Larkin Ventures, LLC
          </p>
        </div>
      </footer>
    </div>
  );
}
