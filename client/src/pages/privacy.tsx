/**
 * @file client/src/pages/privacy.tsx
 * @description Privacy Policy page for First Mover.
 * 
 * Covers data collection, usage, third-party services, and user rights.
 */

import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { ArrowLeft } from "lucide-react";
import { Link } from "wouter";

export default function Privacy() {
  return (
    <div className="min-h-screen bg-background">
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-4">
          <Link href="/">
            <div className="flex items-center gap-2 cursor-pointer">
              <img src="/logo.png" alt="First Mover" className="h-10 w-10 object-contain" />
              <span style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-2xl font-bold tracking-tight">FirstMover</span>
            </div>
          </Link>
          <ThemeToggle />
        </div>
      </nav>

      <main className="container mx-auto px-4 py-24 max-w-3xl">
        <Button variant="ghost" size="sm" asChild className="mb-6" data-testid="button-back">
          <Link href="/">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Home
          </Link>
        </Button>

        <h1 style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-3xl font-bold mb-8">Privacy Policy</h1>
        
        <p className="text-muted-foreground mb-8">
          Last updated: {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
        </p>

        <div className="space-y-8 text-foreground">
          <section>
            <h2 className="text-xl font-semibold mb-3">Overview</h2>
            <p className="text-muted-foreground leading-relaxed">
              First Mover ("we", "our", or "us") is committed to protecting your privacy. This policy explains what information we collect, how we use it, and your rights regarding your data.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">Information We Collect</h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              When you sign in with Replit, we receive and store:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-4">
              <li>Your Replit user ID (unique identifier)</li>
              <li>Email address</li>
              <li>First and last name</li>
              <li>Profile image URL</li>
            </ul>
            <p className="text-muted-foreground leading-relaxed mt-3">
              We do not store your password. Authentication is handled securely by Replit using industry-standard OAuth 2.0 / OpenID Connect protocols.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">How We Use Your Information</h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              We use your information to:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-4">
              <li>Create and maintain your account</li>
              <li>Provide personalized features (alerts, followed users)</li>
              <li>Process subscription payments</li>
              <li>Send important service updates</li>
              <li>Respond to support requests</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">Third-Party Services</h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              We use the following third-party services:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-2 ml-4">
              <li>
                <strong>Replit</strong> - Provides authentication and hosting. Subject to{" "}
                <a href="https://replit.com/site/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                  Replit's Privacy Policy
                </a>.
              </li>
              <li>
                <strong>Stripe</strong> - Processes payments for Pro subscriptions. Your payment details are handled directly by Stripe and never stored on our servers. Subject to{" "}
                <a href="https://stripe.com/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                  Stripe's Privacy Policy
                </a>.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">Data Security</h2>
            <p className="text-muted-foreground leading-relaxed">
              We implement industry-standard security measures including encrypted connections (HTTPS), secure session management, and rate limiting to protect against abuse. Your session data is stored securely and expires after 7 days of inactivity.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">Data Retention</h2>
            <p className="text-muted-foreground leading-relaxed">
              We retain your account data for as long as your account is active. If you wish to delete your account and associated data, please contact us at the email below.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">Your Rights</h2>
            <p className="text-muted-foreground leading-relaxed mb-3">
              You have the right to:
            </p>
            <ul className="list-disc list-inside text-muted-foreground space-y-1 ml-4">
              <li>Access the personal data we hold about you</li>
              <li>Request correction of inaccurate data</li>
              <li>Request deletion of your data</li>
              <li>Cancel your subscription at any time</li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">Changes to This Policy</h2>
            <p className="text-muted-foreground leading-relaxed">
              We may update this privacy policy from time to time. We will notify you of any significant changes by updating the "Last updated" date at the top of this page.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold mb-3">Contact Us</h2>
            <p className="text-muted-foreground leading-relaxed">
              If you have questions about this privacy policy or your data, please contact us through the platform or reach out to our support team.
            </p>
          </section>
        </div>
      </main>

      <footer className="border-t border-border py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          <p className="text-xs text-muted-foreground/70">
            © 2026 Hyde & Larkin Ventures, LLC
          </p>
        </div>
      </footer>
    </div>
  );
}
