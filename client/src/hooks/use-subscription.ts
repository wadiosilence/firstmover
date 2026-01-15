import { useQuery } from "@tanstack/react-query";
import type { FeatureAccess, SubscriptionTier } from "@shared/models/auth";
import { FEATURE_ACCESS } from "@shared/models/auth";
import { useAuth } from "./use-auth";

export interface SubscriptionInfo {
  tier: SubscriptionTier;
  features: FeatureAccess;
  referralCode: string | null;
  expiresAt: string | null;
}

async function fetchSubscription(): Promise<SubscriptionInfo | null> {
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

export function useSubscription() {
  const { isAuthenticated } = useAuth();

  const { data: subscription, isLoading, isFetched } = useQuery<SubscriptionInfo | null>({
    queryKey: ["/api/subscription"],
    queryFn: fetchSubscription,
    enabled: isAuthenticated,
    retry: false,
    staleTime: 1000 * 60 * 5,
  });

  const isReady = !isAuthenticated || isFetched;
  const tier: SubscriptionTier = subscription?.tier || "free";
  const features: FeatureAccess = subscription?.features || FEATURE_ACCESS.free;
  const isPro = tier === "pro";

  return {
    tier,
    features,
    isPro,
    isLoading: isLoading && isAuthenticated,
    isReady,
    referralCode: subscription?.referralCode || null,
    expiresAt: subscription?.expiresAt || null,
  };
}
