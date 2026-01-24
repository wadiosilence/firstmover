/**
 * @file client/src/hooks/use-subscription.ts
 * @description Subscription state hook for MarketPulse.
 * 
 * Provides subscription tier and feature access information for the
 * authenticated user. Used throughout the app for feature gating
 * and upgrade prompts.
 * 
 * Features are soft-gated: free users see what they're missing with
 * upgrade prompts rather than completely hidden features.
 * 
 * @exports useSubscription - Hook for subscription state
 * @exports SubscriptionInfo - Type for subscription data
 */

import { useQuery } from "@tanstack/react-query";
import type { FeatureAccess, SubscriptionTier } from "@shared/models/auth";
import { FEATURE_ACCESS } from "@shared/models/auth";
import { useAuth } from "./use-auth";

/**
 * Subscription information returned from the API.
 */
export interface SubscriptionInfo {
  tier: SubscriptionTier;
  features: FeatureAccess;
  referralCode: string | null;
  expiresAt: string | null;
  isAdmin?: boolean;
}

/**
 * Fetches subscription info for the current user.
 * 
 * @returns Promise<SubscriptionInfo | null> - Subscription data or null if not authenticated
 */
async function fetchSubscription(): Promise<SubscriptionInfo | null> {
  // GET /api/subscription - Returns tier, features, and subscription details
  const response = await fetch("/api/subscription", {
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
 * Hook for subscription state and feature access.
 * 
 * Provides subscription tier information and feature flags for
 * implementing soft-gated features with upgrade prompts.
 * Only queries when user is authenticated.
 * 
 * @returns Subscription state:
 *   - tier: Current subscription tier ("free" or "pro")
 *   - features: Feature access flags for the tier
 *   - isPro: Convenience boolean for Pro tier check
 *   - isLoading: Whether subscription data is loading
 *   - isReady: Whether subscription state is determined
 *   - referralCode: User's referral code if set
 *   - expiresAt: Subscription expiration date if applicable
 * 
 * @example
 * const { isPro, features } = useSubscription();
 * 
 * // Check specific feature access
 * if (features.csvExport) {
 *   showExportButton();
 * } else {
 *   showUpgradePrompt();
 * }
 * 
 * // Quick Pro check
 * if (isPro) {
 *   // User has full access
 * }
 */
export function useSubscription() {
  const { isAuthenticated } = useAuth();

  const { data: subscription, isLoading, isFetched } = useQuery<SubscriptionInfo | null>({
    queryKey: ["/api/subscription"],
    queryFn: fetchSubscription,
    enabled: isAuthenticated, // Only query when authenticated
    retry: false,
    staleTime: 1000 * 60 * 5, // 5-minute cache
  });

  // Determine ready state (not auth'd = ready with defaults)
  const isReady = !isAuthenticated || isFetched;
  
  // Default to free tier if no subscription data
  const tier: SubscriptionTier = subscription?.tier || "free";
  const features: FeatureAccess = subscription?.features || FEATURE_ACCESS.free;
  const isPro = tier === "pro";
  const isGodMode = subscription?.isAdmin === true;

  return {
    tier,
    features,
    isPro,
    isGodMode,
    isLoading: isLoading && isAuthenticated,
    isReady,
    referralCode: subscription?.referralCode || null,
    expiresAt: subscription?.expiresAt || null,
  };
}
