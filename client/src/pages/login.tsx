import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
import { ArrowLeft } from "lucide-react";

/**
 * Beta access login page.
 * Separate login page for beta users who have been invited to the platform.
 */
export default function Login() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <a href="/" className="flex items-center gap-2" data-testid="link-home">
              <img src="/logo.png" alt="First Mover" className="h-10 w-10 object-contain" />
              <span style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-2xl font-bold tracking-tight">FirstMover</span>
            </a>
          </div>
          <ThemeToggle />
        </div>
      </nav>

      <main className="flex-1 flex items-center justify-center pt-16 px-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-2xl">
              Beta Access
            </CardTitle>
            <CardDescription>
              Sign in with email, Google, GitHub, or Apple to access the beta. You must be on the invite list to proceed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button size="lg" className="w-full" asChild data-testid="button-login">
              <a href="/api/login">Sign In</a>
            </Button>
            <div className="text-center">
              <a 
                href="/" 
                className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
                data-testid="link-back-home"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to home
              </a>
            </div>
          </CardContent>
        </Card>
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
