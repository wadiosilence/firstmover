/**
 * @file Early Access Signup Page
 * @description Conversion-focused early access signup page for FirstMover prospects.
 * Features Mailchimp form integration, dark mode aesthetic, and mobile-responsive design.
 */

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Check, TrendingUp, Users, Bell } from "lucide-react";
import { SiX } from "react-icons/si";

export default function EarlyAccessPage() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [tradingPlatform, setTradingPlatform] = useState("");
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
    const baseUrl = "https://firstmover.us7.list-manage.com/subscribe/post-json";
    const params = new URLSearchParams({
      u: "819512222103b304769f83f40",
      id: "fbe20263b0",
      f_id: "00f4c6e1f0",
      EMAIL: email,
      FNAME: firstName,
      PLATFORM: tradingPlatform,
      tags: "3271510",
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
    <div className="min-h-screen bg-background">
      {/* Subtle grid pattern background */}
      <div className="fixed inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:50px_50px] pointer-events-none" />
      
      <div className="relative">
        {/* Header */}
        <header className="container mx-auto px-4 py-6">
          <div className="flex items-center justify-between">
            <a href="/" className="flex items-center gap-2" data-testid="link-logo">
              <span 
                style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} 
                className="text-xl font-bold tracking-tight"
              >
                FirstMover
              </span>
            </a>
            <span className="text-sm text-muted-foreground hidden sm:block">
              Track Smart Money in Prediction Markets
            </span>
          </div>
        </header>

        {/* Hero Section */}
        <section className="container mx-auto px-4 py-12 md:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <h1 
              style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} 
              className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl"
            >
              Get Early Access to FirstMover
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
              Be among the first to track fresh account activity and smart money movements before markets move.
            </p>
          </div>
        </section>

        {/* Value Propositions */}
        <section className="container mx-auto px-4 pb-12">
          <div className="mx-auto max-w-3xl">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="flex items-start gap-3 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <TrendingUp className="h-5 w-5 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Track new accounts placing their first bets on Polymarket and Kalshi
                </p>
              </div>
              <div className="flex items-start gap-3 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Users className="h-5 w-5 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Identify coordinated activity and informed trader patterns
                </p>
              </div>
              <div className="flex items-start gap-3 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Bell className="h-5 w-5 text-primary" />
                </div>
                <p className="text-sm text-muted-foreground">
                  Get real-time alerts when smart money enters a market
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* The Pitch */}
        <section className="container mx-auto px-4 pb-12">
          <div className="mx-auto max-w-2xl">
            <p className="text-center text-muted-foreground leading-relaxed">
              Most traders see the same information at the same time. FirstMover gives you a different edge: visibility into fresh account activity that often signals informed positions or coordinated moves. By the time the crowd notices, you're already positioned.
            </p>
          </div>
        </section>

        {/* Form Section */}
        <section className="container mx-auto px-4 pb-20">
          <div className="mx-auto max-w-md">
            <Card className="border-border/50 bg-card/50 backdrop-blur">
              <CardContent className="p-6">
                {isSubmitted ? (
                  <div className="text-center py-8" data-testid="success-message">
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
                  <>
                    <h3 
                      style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} 
                      className="text-xl font-bold mb-6 text-center"
                    >
                      Reserve Your Spot
                    </h3>
                    
                    <form 
                      onSubmit={handleSubmit}
                      className="space-y-4"
                      data-testid="form-early-access"
                    >
                      {/* Email Field */}
                      <div className="space-y-2">
                        <label htmlFor="mce-EMAIL" className="text-sm font-medium">
                          Email <span className="text-destructive">*</span>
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
                          className={`flex h-10 w-full rounded-md border ${emailError ? 'border-destructive' : 'border-input'} bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-colors`}
                          placeholder="you@example.com"
                          data-testid="input-email"
                        />
                        {emailError && (
                          <p className="text-sm text-destructive">{emailError}</p>
                        )}
                      </div>
                      
                      {/* First Name Field */}
                      <div className="space-y-2">
                        <label htmlFor="mce-FNAME" className="text-sm font-medium">
                          First Name <span className="text-muted-foreground">(optional)</span>
                        </label>
                        <input 
                          type="text" 
                          id="mce-FNAME"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
                          placeholder="Your first name"
                          data-testid="input-fname"
                        />
                      </div>
                      
                      {/* Trading Platform Dropdown */}
                      <div className="space-y-2">
                        <label htmlFor="trading-platform" className="text-sm font-medium">
                          Currently trade on <span className="text-muted-foreground">(optional)</span>
                        </label>
                        <Select value={tradingPlatform} onValueChange={setTradingPlatform}>
                          <SelectTrigger className="w-full h-10" data-testid="select-platform">
                            <SelectValue placeholder="Select platform" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="polymarket">Polymarket</SelectItem>
                            <SelectItem value="kalshi">Kalshi</SelectItem>
                            <SelectItem value="both">Both</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                            <SelectItem value="researching">Just researching</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      
                      {/* Submit Button */}
                      <Button 
                        type="submit" 
                        size="lg"
                        className="w-full"
                        disabled={isSubmitting}
                        data-testid="button-submit"
                      >
                        {isSubmitting ? "Submitting..." : "Get Early Access"}
                      </Button>
                      
                      <p className="text-xs text-center text-muted-foreground pt-2">
                        We'll email you when beta access is ready. No spam, just signal.
                      </p>
                    </form>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Footer */}
        <footer className="container mx-auto px-4 py-8 border-t border-border/50">
          <div className="flex flex-col items-center justify-center gap-4 text-center">
            <a 
              href="https://x.com/getfirstmover" 
              target="_blank" 
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
              data-testid="link-twitter"
            >
              <SiX className="h-4 w-4" />
              @getfirstmover
            </a>
            <p className="text-xs text-muted-foreground">
              We respect your inbox. Unsubscribe anytime.
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
