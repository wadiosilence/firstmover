import { useLocation, Link } from "wouter";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard,
  Activity,
  TrendingUp,
  Users,
  Settings,
  Bell,
  Network,
  Shield,
  CheckCircle2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ProBadge } from "@/components/pro-badge";
import { useSubscription } from "@/hooks/use-subscription";
import { useAdmin } from "@/hooks/use-admin";

const mainNavItems = [
  {
    title: "Dashboard",
    url: "/",
    icon: LayoutDashboard,
    isPro: false,
  },
  {
    title: "Bet Feed",
    url: "/bets",
    icon: Activity,
    isPro: false,
    badge: "Live",
  },
  {
    title: "Markets",
    url: "/markets",
    icon: TrendingUp,
    isPro: false,
  },
  {
    title: "New Users",
    url: "/users",
    icon: Users,
    isPro: false,
  },
  {
    title: "Clusters",
    url: "/clusters",
    icon: Network,
    isPro: true,
  },
];

const secondaryNavItems = [
  {
    title: "Alerts",
    url: "/alerts",
    icon: Bell,
  },
  {
    title: "Settings",
    url: "/settings",
    icon: Settings,
  },
];

export function AppSidebar() {
  const [location] = useLocation();
  const { isPro, isReady } = useSubscription();
  const { isAdmin } = useAdmin();

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <Link href="/" className="flex items-center gap-2">
          <img 
            src="/logo.png" 
            alt="First Mover" 
            className="w-10 h-10 object-contain"
          />
          <div className="flex flex-col">
            <span style={{ fontFamily: '"Zalando Sans Expanded", sans-serif' }} className="text-xl font-bold tracking-tight">FirstMover</span>
            <span className="text-xs text-muted-foreground">Prediction Tracker</span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-xs uppercase tracking-wide text-muted-foreground">
            Navigation
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNavItems.map((item) => {
                const isActive = location === item.url;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      className="gap-3"
                    >
                      <Link href={item.url} data-testid={`link-nav-${item.title.toLowerCase().replace(" ", "-")}`}>
                        <item.icon className="w-4 h-4" />
                        <span>{item.title}</span>
                        {item.badge && (
                          <Badge variant="secondary" className="ml-auto text-xs">
                            {item.badge}
                          </Badge>
                        )}
                        {item.isPro && isReady && !isPro && (
                          <ProBadge className="ml-auto" />
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-xs uppercase tracking-wide text-muted-foreground">
            Settings
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {secondaryNavItems.map((item) => {
                const isActive = location === item.url;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      className="gap-3"
                    >
                      <Link href={item.url} data-testid={`link-nav-${item.title.toLowerCase()}`}>
                        <item.icon className="w-4 h-4" />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel className="text-xs uppercase tracking-wide text-muted-foreground">
              Admin
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location === "/admin"}
                    className="gap-3"
                  >
                    <Link href="/admin" data-testid="link-nav-admin">
                      <Shield className="w-4 h-4" />
                      <span>Admin Panel</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    asChild
                    isActive={location === "/admin/resolve-markets"}
                    className="gap-3"
                  >
                    <Link href="/admin/resolve-markets" data-testid="link-nav-resolve-markets">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Resolve Markets</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <div className="w-2 h-2 rounded-full bg-chart-2 animate-pulse" />
          <span>Live data streaming</span>
        </div>
        <a
          href="mailto:Founder@firstmover.co"
          className="text-xs text-muted-foreground hover:text-foreground transition-colors"
          data-testid="link-contact-us"
        >
          Contact us: Founder@firstmover.co
        </a>
      </SidebarFooter>
    </Sidebar>
  );
}
