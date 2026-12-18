import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { useAuth } from "@/hooks/use-auth";
import MarketEdge from "@/pages/market-edge";
import MyTrades from "@/pages/my-trades";
import PickScorecard from "@/pages/pick-scorecard";
import Dashboard from "@/pages/dashboard";
import Bets from "@/pages/bets";
import Markets from "@/pages/markets";
import UsersPage from "@/pages/users";
import Alerts from "@/pages/alerts";
import Clusters from "@/pages/clusters";
import Settings from "@/pages/settings";
import Upgrade from "@/pages/upgrade";
import Admin from "@/pages/admin";
import AdminResolveMarkets from "@/pages/admin-resolve-markets";
import Login from "@/pages/login";
import Privacy from "@/pages/privacy";
import NotFound from "@/pages/not-found";
import { Loader2 } from "lucide-react";

function Router() {
  return (
    <Switch>
      <Route path="/" component={MarketEdge} />
      <Route path="/market-edge" component={MarketEdge} />
      <Route path="/my-trades" component={MyTrades} />
      <Route path="/scorecard" component={PickScorecard} />
      {/* Parked (parts bin): new-account tracker pages, hidden from the nav.
          They need ENABLE_LEGACY_INGESTION=1 on the server to show live data. */}
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/bets" component={Bets} />
      <Route path="/markets" component={Markets} />
      <Route path="/users" component={UsersPage} />
      <Route path="/alerts" component={Alerts} />
      <Route path="/clusters" component={Clusters} />
      <Route path="/settings" component={Settings} />
      <Route path="/upgrade" component={Upgrade} />
      <Route path="/admin" component={Admin} />
      <Route path="/admin/resolve-markets" component={AdminResolveMarkets} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AuthenticatedApp() {
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <AppSidebar />
        <div className="flex flex-col flex-1 overflow-hidden">
          <header className="flex items-center justify-between gap-4 h-14 px-4 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
            <SidebarTrigger data-testid="button-sidebar-toggle" />
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <UserMenu />
            </div>
          </header>
          <main className="flex-1 overflow-auto">
            <Router />
          </main>
          <footer className="border-t border-border py-4 px-4">
            <p className="text-center text-xs text-muted-foreground/70">
              © 2026 Hyde & Larkin Ventures, LLC
            </p>
          </footer>
        </div>
      </div>
    </SidebarProvider>
  );
}

function AppContent() {
  const { isLoading, isAuthenticated } = useAuth();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Public pages accessible without authentication.
  // Parked: the marketing landing page and early-access form. Signed-out
  // visitors now go straight to the login page.
  return (
    <Switch>
      <Route path="/privacy" component={Privacy} />
      <Route path="/early-access">
        <Redirect to={isAuthenticated ? "/" : "/login"} />
      </Route>
      <Route path="/login">
        {isAuthenticated ? <Redirect to="/" /> : <Login />}
      </Route>
      <Route>
        {isAuthenticated ? <AuthenticatedApp /> : <Login />}
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppContent />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
