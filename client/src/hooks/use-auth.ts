/**
 * @file client/src/hooks/use-auth.ts
 * @description Authentication hook for MarketPulse.
 * 
 * Provides authentication state and operations via Replit Auth integration.
 * Uses TanStack Query for caching user data with a 5-minute stale time.
 * 
 * @exports useAuth - Hook for authentication state and operations
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { User } from "@shared/models/auth";

/**
 * Fetches the current authenticated user from the server.
 * 
 * @returns Promise<User | null> - The user object if authenticated, null otherwise
 */
async function fetchUser(): Promise<User | null> {
  // GET /api/auth/user - Returns current user or 401 if not authenticated
  const response = await fetch("/api/auth/user", {
    credentials: "include",
  });

  if (response.status === 401) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`${response.status}: ${response.statusText}`);
  }

  return response.json();
}

/**
 * Logs out the current user by redirecting to the logout endpoint.
 * The server handles session destruction and OIDC logout.
 */
async function logout(): Promise<void> {
  window.location.href = "/api/logout";
}

/**
 * Hook for authentication state and operations.
 * 
 * @returns Authentication state and methods:
 *   - user: Current authenticated user or undefined
 *   - isLoading: Whether the auth check is in progress
 *   - isAuthenticated: Whether user is logged in
 *   - logout: Function to log out the user
 *   - isLoggingOut: Whether logout is in progress
 * 
 * @example
 * const { user, isAuthenticated, logout } = useAuth();
 * 
 * if (isAuthenticated) {
 *   console.log(`Welcome, ${user.firstName}`);
 * }
 */
export function useAuth() {
  const queryClient = useQueryClient();
  
  // Query for current user with 5-minute cache
  const { data: user, isLoading } = useQuery<User | null>({
    queryKey: ["/api/auth/user"],
    queryFn: fetchUser,
    retry: false,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  // Logout mutation - clears user from cache on success
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.setQueryData(["/api/auth/user"], null);
    },
  });

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
    logout: logoutMutation.mutate,
    isLoggingOut: logoutMutation.isPending,
  };
}
