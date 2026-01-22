/**
 * @file client/src/pages/admin.tsx
 * @description Admin panel page for MarketPulse platform management.
 * 
 * This page provides administrative functionality for platform operators:
 * - Dashboard metrics (users, subscribers, volume, alerts)
 * - User management with search, filtering, and pagination
 * - Gift Pro subscription to beta testers
 * - Role management (promote/demote admins)
 * - Audit log viewing for recent admin actions
 * 
 * Access is restricted to users with admin role via the sidebar navigation.
 * All actions are logged to the audit trail for accountability.
 */

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { 
  Users, 
  Crown, 
  Gift, 
  Activity, 
  DollarSign, 
  Bell,
  Shield,
  UserPlus,
  Search,
  MoreHorizontal,
  X,
  Check,
  Clock,
  Mail,
  UserCheck,
  UserX,
  Trash2,
  Plus
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";

interface AdminMetrics {
  totalUsers: number;
  proUsers: number;
  freeUsers: number;
  giftedUsers: number;
  totalBets: number;
  totalVolume: number;
  recentSignups: number;
  activeAlerts: number;
}

interface User {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  role: string | null;
  subscriptionTier: string | null;
  isGifted: boolean | null;
  giftExpiresAt: string | null;
  createdAt: string | null;
}

interface UserListResult {
  users: User[];
  total: number;
  page: number;
  limit: number;
}

interface AuditLog {
  id: string;
  adminId: string;
  adminEmail: string | null;
  action: string;
  targetUserId: string | null;
  targetUserEmail: string | null;
  details: string | null;
  createdAt: string | null;
}

interface AllowlistEntry {
  id: string;
  email: string;
  status: "pending" | "accepted" | "revoked";
  notes: string | null;
  invitedByEmail: string | null;
  acceptedAt: string | null;
  createdAt: string | null;
}

export default function Admin() {
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [tierFilter, setTierFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [giftDuration, setGiftDuration] = useState<string>("30");
  const [giftNotes, setGiftNotes] = useState("");
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteNotes, setInviteNotes] = useState("");

  const { data: metrics, isLoading: metricsLoading } = useQuery<AdminMetrics>({
    queryKey: ["/api/admin/metrics"],
    queryFn: async () => {
      const res = await fetch("/api/admin/metrics", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch metrics");
      return res.json();
    },
  });

  const { data: usersData, isLoading: usersLoading } = useQuery<UserListResult>({
    queryKey: ["/api/admin/users", searchQuery, roleFilter, tierFilter, page],
    queryFn: async ({ queryKey }) => {
      const [, search, role, tier, pg] = queryKey as [string, string, string, string, number];
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (role !== "all") params.set("role", role);
      if (tier !== "all") params.set("tier", tier);
      params.set("page", String(pg));
      const res = await fetch(`/api/admin/users?${params.toString()}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch users");
      return res.json();
    },
  });

  const { data: auditLogs } = useQuery<{ logs: AuditLog[]; total: number }>({
    queryKey: ["/api/admin/audit-logs"],
    queryFn: async () => {
      const res = await fetch("/api/admin/audit-logs?limit=10", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch audit logs");
      return res.json();
    },
  });

  const { data: allowlist, isLoading: allowlistLoading } = useQuery<AllowlistEntry[]>({
    queryKey: ["/api/admin/allowlist"],
    queryFn: async () => {
      const res = await fetch("/api/admin/allowlist", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch allowlist");
      return res.json();
    },
  });

  const giftMutation = useMutation({
    mutationFn: async ({ userId, duration, notes }: { userId: string; duration: number; notes?: string }) => {
      return apiRequest("POST", `/api/admin/users/${userId}/gift`, { duration, notes });
    },
    onSuccess: () => {
      toast({ title: "Pro access granted", description: "User now has Pro features" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/metrics"] });
      setGiftModalOpen(false);
      setSelectedUser(null);
      setGiftNotes("");
    },
    onError: () => {
      toast({ title: "Failed to gift Pro", description: "Please try again", variant: "destructive" });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: async (userId: string) => {
      return apiRequest("POST", `/api/admin/users/${userId}/revoke-gift`);
    },
    onSuccess: () => {
      toast({ title: "Gift revoked", description: "User returned to Free tier" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/metrics"] });
    },
    onError: () => {
      toast({ title: "Failed to revoke gift", description: "Please try again", variant: "destructive" });
    },
  });

  const roleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      return apiRequest("PATCH", `/api/admin/users/${userId}/role`, { role });
    },
    onSuccess: () => {
      toast({ title: "Role updated" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
    },
    onError: () => {
      toast({ title: "Failed to update role", description: "Please try again", variant: "destructive" });
    },
  });

  const inviteMutation = useMutation({
    mutationFn: async ({ email, notes }: { email: string; notes?: string }) => {
      return apiRequest("POST", "/api/admin/allowlist", { email, notes });
    },
    onSuccess: () => {
      toast({ title: "Invite sent", description: "User can now sign in" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/allowlist"] });
      setInviteModalOpen(false);
      setInviteEmail("");
      setInviteNotes("");
    },
    onError: (error: any) => {
      const message = error?.message?.includes("already") ? "Email already in allowlist" : "Please try again";
      toast({ title: "Failed to add invite", description: message, variant: "destructive" });
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("PATCH", `/api/admin/allowlist/${id}`, { status: "revoked" });
    },
    onSuccess: () => {
      toast({ title: "Invite revoked", description: "User can no longer sign in" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/allowlist"] });
    },
    onError: () => {
      toast({ title: "Failed to revoke invite", description: "Please try again", variant: "destructive" });
    },
  });

  const reinstateInviteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("PATCH", `/api/admin/allowlist/${id}`, { status: "pending" });
    },
    onSuccess: () => {
      toast({ title: "Invite reinstated", description: "User can now sign in again" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/allowlist"] });
    },
    onError: () => {
      toast({ title: "Failed to reinstate invite", description: "Please try again", variant: "destructive" });
    },
  });

  const deleteInviteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/admin/allowlist/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Invite deleted" });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/allowlist"] });
    },
    onError: () => {
      toast({ title: "Failed to delete invite", description: "Please try again", variant: "destructive" });
    },
  });

  const handleGiftPro = (user: User) => {
    setSelectedUser(user);
    setGiftModalOpen(true);
  };

  const handleConfirmGift = () => {
    if (!selectedUser) return;
    giftMutation.mutate({
      userId: selectedUser.id,
      duration: parseInt(giftDuration),
      notes: giftNotes || undefined,
    });
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return "N/A";
    return new Date(dateStr).toLocaleDateString();
  };

  const formatVolume = (volume: number): string => {
    if (volume >= 1000000) return (volume / 1000000).toFixed(1) + "M";
    if (volume >= 1000) return (volume / 1000).toFixed(1) + "K";
    return volume.toFixed(0);
  };

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6" data-testid="page-admin">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Shield className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-semibold tracking-tight">Admin Panel</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Manage users, subscriptions, and monitor platform activity
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metricsLoading ? (
          [...Array(4)].map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <Skeleton className="h-20" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Users</p>
                    <p className="text-2xl font-bold font-mono">{metrics?.totalUsers || 0}</p>
                    <p className="text-xs text-muted-foreground">{metrics?.recentSignups || 0} this week</p>
                  </div>
                  <div className="p-3 rounded-md bg-primary/10">
                    <Users className="h-5 w-5 text-primary" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Pro Subscribers</p>
                    <p className="text-2xl font-bold font-mono">{metrics?.proUsers || 0}</p>
                    <p className="text-xs text-muted-foreground">{metrics?.giftedUsers || 0} gifted</p>
                  </div>
                  <div className="p-3 rounded-md bg-chart-2/10">
                    <Crown className="h-5 w-5 text-chart-2" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Total Volume</p>
                    <p className="text-2xl font-bold font-mono">${formatVolume(metrics?.totalVolume || 0)}</p>
                    <p className="text-xs text-muted-foreground">{metrics?.totalBets || 0} bets tracked</p>
                  </div>
                  <div className="p-3 rounded-md bg-chart-1/10">
                    <DollarSign className="h-5 w-5 text-chart-1" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Active Alerts</p>
                    <p className="text-2xl font-bold font-mono">{metrics?.activeAlerts || 0}</p>
                    <p className="text-xs text-muted-foreground">Monitoring</p>
                  </div>
                  <div className="p-3 rounded-md bg-chart-4/10">
                    <Bell className="h-5 w-5 text-chart-4" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            User Management
          </CardTitle>
          <CardDescription>
            View, manage, and gift Pro subscriptions to users
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by email or name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-search-users"
              />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-[140px]" data-testid="select-role-filter">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="user">User</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
            <Select value={tierFilter} onValueChange={setTierFilter}>
              <SelectTrigger className="w-[140px]" data-testid="select-tier-filter">
                <SelectValue placeholder="Tier" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Tiers</SelectItem>
                <SelectItem value="free">Free</SelectItem>
                <SelectItem value="pro">Pro</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {usersLoading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : usersData?.users && usersData.users.length > 0 ? (
            <>
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Subscription</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead className="w-[60px]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usersData.users.map((user) => (
                      <TableRow key={user.id} data-testid={`row-user-${user.id}`}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center">
                              {user.profileImageUrl ? (
                                <img 
                                  src={user.profileImageUrl} 
                                  alt="" 
                                  className="h-8 w-8 rounded-full"
                                />
                              ) : (
                                <span className="text-xs font-medium">
                                  {(user.firstName?.[0] || user.email?.[0] || "?").toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div>
                              <p className="font-medium text-sm">
                                {user.firstName && user.lastName 
                                  ? `${user.firstName} ${user.lastName}`
                                  : user.email || "Unknown"
                                }
                              </p>
                              {user.email && (
                                <p className="text-xs text-muted-foreground">{user.email}</p>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                            {user.role === "admin" && <Shield className="h-3 w-3 mr-1" />}
                            {user.role || "user"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge 
                              variant={user.subscriptionTier === "pro" ? "default" : "outline"}
                              className={user.subscriptionTier === "pro" ? "bg-chart-2 hover:bg-chart-2" : ""}
                            >
                              {user.subscriptionTier === "pro" && <Crown className="h-3 w-3 mr-1" />}
                              {user.subscriptionTier || "free"}
                            </Badge>
                            {user.isGifted && (
                              <Badge variant="secondary" className="text-xs">
                                <Gift className="h-3 w-3 mr-1" />
                                Gifted
                              </Badge>
                            )}
                          </div>
                          {user.isGifted && user.giftExpiresAt && (
                            <p className="text-xs text-muted-foreground mt-1">
                              Expires: {formatDate(user.giftExpiresAt)}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDate(user.createdAt)}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button 
                                variant="ghost" 
                                size="icon"
                                data-testid={`button-user-actions-${user.id}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {user.subscriptionTier !== "pro" && (
                                <DropdownMenuItem 
                                  onClick={() => handleGiftPro(user)}
                                  data-testid={`button-gift-pro-${user.id}`}
                                >
                                  <Gift className="h-4 w-4 mr-2" />
                                  Gift Pro
                                </DropdownMenuItem>
                              )}
                              {user.isGifted && (
                                <DropdownMenuItem 
                                  onClick={() => revokeMutation.mutate(user.id)}
                                  className="text-destructive"
                                  data-testid={`button-revoke-gift-${user.id}`}
                                >
                                  <X className="h-4 w-4 mr-2" />
                                  Revoke Gift
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              {user.role !== "admin" ? (
                                <DropdownMenuItem 
                                  onClick={() => roleMutation.mutate({ userId: user.id, role: "admin" })}
                                  data-testid={`button-make-admin-${user.id}`}
                                >
                                  <Shield className="h-4 w-4 mr-2" />
                                  Make Admin
                                </DropdownMenuItem>
                              ) : (
                                <DropdownMenuItem 
                                  onClick={() => roleMutation.mutate({ userId: user.id, role: "user" })}
                                  data-testid={`button-remove-admin-${user.id}`}
                                >
                                  <Users className="h-4 w-4 mr-2" />
                                  Remove Admin
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {usersData.total > usersData.limit && (
                <div className="flex items-center justify-between mt-4">
                  <p className="text-sm text-muted-foreground">
                    Showing {(page - 1) * usersData.limit + 1} - {Math.min(page * usersData.limit, usersData.total)} of {usersData.total}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page === 1}
                      data-testid="button-prev-page"
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage(p => p + 1)}
                      disabled={page * usersData.limit >= usersData.total}
                      data-testid="button-next-page"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <UserPlus className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <p className="text-sm text-muted-foreground">No users found</p>
              <p className="text-xs text-muted-foreground mt-1">
                Users will appear here after signing up
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Mail className="h-5 w-5" />
                Beta Access List
              </CardTitle>
              <CardDescription>
                Manage who can sign up during invite-only beta
              </CardDescription>
            </div>
            <Button onClick={() => setInviteModalOpen(true)} data-testid="button-add-invite">
              <Plus className="h-4 w-4 mr-2" />
              Invite User
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {allowlistLoading ? (
            <div className="space-y-2">
              {[...Array(3)].map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : allowlist && allowlist.length > 0 ? (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Invited By</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="w-[100px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {allowlist.map((entry) => (
                    <TableRow key={entry.id} data-testid={`row-invite-${entry.id}`}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Mail className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{entry.email}</span>
                        </div>
                        {entry.notes && (
                          <p className="text-xs text-muted-foreground mt-1">{entry.notes}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge 
                          variant={
                            entry.status === "accepted" ? "default" : 
                            entry.status === "revoked" ? "destructive" : 
                            "secondary"
                          }
                        >
                          {entry.status === "accepted" && <UserCheck className="h-3 w-3 mr-1" />}
                          {entry.status === "revoked" && <UserX className="h-3 w-3 mr-1" />}
                          {entry.status === "pending" && <Clock className="h-3 w-3 mr-1" />}
                          {entry.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {entry.invitedByEmail || "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(entry.createdAt)}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          {entry.status !== "revoked" ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => revokeInviteMutation.mutate(entry.id)}
                              title="Revoke access"
                              data-testid={`button-revoke-invite-${entry.id}`}
                            >
                              <UserX className="h-4 w-4" />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => reinstateInviteMutation.mutate(entry.id)}
                              title="Reinstate access"
                              data-testid={`button-reinstate-invite-${entry.id}`}
                            >
                              <UserCheck className="h-4 w-4" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteInviteMutation.mutate(entry.id)}
                            title="Delete invite"
                            data-testid={`button-delete-invite-${entry.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Mail className="h-10 w-10 text-muted-foreground/50 mb-3" />
              <p className="text-sm text-muted-foreground">No beta invites yet</p>
              <p className="text-xs text-muted-foreground mt-1">
                Add email addresses to allow users to sign up
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {auditLogs && auditLogs.logs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5" />
              Recent Activity
            </CardTitle>
            <CardDescription>Admin actions audit log</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {auditLogs.logs.slice(0, 5).map((log) => (
                <div key={log.id} className="flex items-start gap-3 text-sm">
                  <div className="p-1.5 rounded-full bg-muted">
                    {log.action === "gift_pro" && <Gift className="h-3 w-3" />}
                    {log.action === "revoke_gift" && <X className="h-3 w-3" />}
                    {log.action === "change_role" && <Shield className="h-3 w-3" />}
                    {!["gift_pro", "revoke_gift", "change_role"].includes(log.action) && <Activity className="h-3 w-3" />}
                  </div>
                  <div className="flex-1">
                    <p>
                      <span className="font-medium">{log.adminEmail || "Admin"}</span>
                      {" "}
                      {log.action === "gift_pro" && "gifted Pro to"}
                      {log.action === "revoke_gift" && "revoked gift from"}
                      {log.action === "change_role" && "changed role for"}
                      {" "}
                      <span className="font-medium">{log.targetUserEmail || "user"}</span>
                    </p>
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDate(log.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={giftModalOpen} onOpenChange={setGiftModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Gift className="h-5 w-5" />
              Gift Pro Subscription
            </DialogTitle>
            <DialogDescription>
              Grant free Pro access to {selectedUser?.email || selectedUser?.firstName || "this user"}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="duration">Duration</Label>
              <Select value={giftDuration} onValueChange={setGiftDuration}>
                <SelectTrigger id="duration" data-testid="select-gift-duration">
                  <SelectValue placeholder="Select duration" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 days</SelectItem>
                  <SelectItem value="90">90 days</SelectItem>
                  <SelectItem value="365">1 year</SelectItem>
                  <SelectItem value="-1">Unlimited</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Notes (optional)</Label>
              <Textarea
                id="notes"
                placeholder="e.g., Beta tester, Influencer partnership..."
                value={giftNotes}
                onChange={(e) => setGiftNotes(e.target.value)}
                data-testid="input-gift-notes"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setGiftModalOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleConfirmGift}
              disabled={giftMutation.isPending}
              data-testid="button-confirm-gift"
            >
              {giftMutation.isPending ? (
                "Gifting..."
              ) : (
                <>
                  <Check className="h-4 w-4 mr-2" />
                  Gift Pro
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={inviteModalOpen} onOpenChange={setInviteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Invite Beta User
            </DialogTitle>
            <DialogDescription>
              Add an email to the beta access list. The user can then sign up with this email.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="invite-email">Email Address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="user@example.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                data-testid="input-invite-email"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="invite-notes">Notes (optional)</Label>
              <Textarea
                id="invite-notes"
                placeholder="e.g., Beta tester, Friend referral..."
                value={inviteNotes}
                onChange={(e) => setInviteNotes(e.target.value)}
                data-testid="input-invite-notes"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setInviteModalOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={() => inviteMutation.mutate({ email: inviteEmail, notes: inviteNotes || undefined })}
              disabled={inviteMutation.isPending || !inviteEmail.includes("@")}
              data-testid="button-confirm-invite"
            >
              {inviteMutation.isPending ? (
                "Inviting..."
              ) : (
                <>
                  <Check className="h-4 w-4 mr-2" />
                  Add to List
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
