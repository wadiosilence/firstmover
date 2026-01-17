/**
 * @file client/src/hooks/use-admin.ts
 * @description Admin access hook for MarketPulse.
 * 
 * Provides admin role verification for conditionally showing admin UI.
 * Uses database-backed role checking (not session data) for accuracy.
 * Only queries when user is authenticated to avoid unnecessary requests.
 * 
 * @exports useAdmin - Hook for admin role verification
 */

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./use-auth";

/**
 * Response from the admin check endpoint.
 */
interface AdminCheckResult {
  isAdmin: boolean;
}

/**
 * Checks if the current user has admin role.
 * 
 * @returns Promise<AdminCheckResult> - Object with isAdmin boolean
 */
async function checkAdmin(): Promise<AdminCheckResult> {
  // GET /api/admin/check - Returns { isAdmin: boolean }
  // Checks database role, not session data
  const response = await fetch("/api/admin/check", {
    credentials: "include",
  });

  // Return false for auth errors (don't throw)
  if (response.status === 401 || response.status === 403) {
    return { isAdmin: false };
  }

  if (!response.ok) {
    return { isAdmin: false };
  }

  return response.json();
}

/**
 * Hook for checking admin role access.
 * 
 * Uses the authentication state from useAuth to conditionally
 * enable the admin check query. Only queries the server when
 * the user is already authenticated.
 * 
 * @returns Admin role state:
 *   - isAdmin: Whether current user has admin role
 *   - isLoading: Whether the check is in progress
 * 
 * @example
 * const { isAdmin, isLoading } = useAdmin();
 * 
 * if (isAdmin) {
 *   // Show admin panel link in sidebar
 * }
 */
export function useAdmin() {
  // Only check admin status if user is authenticated
  const { isAuthenticated } = useAuth();

  const { data, isLoading } = useQuery<AdminCheckResult>({
    queryKey: ["/api/admin/check"],
    queryFn: checkAdmin,
    enabled: isAuthenticated, // Only query when authenticated
    retry: false,
    staleTime: 1000 * 60 * 5, // 5-minute cache
  });

  return {
    isAdmin: data?.isAdmin ?? false,
    isLoading,
  };
}
