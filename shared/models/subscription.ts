import type { SubscriptionTier, SubscriptionStatus, FeatureAccess } from "./auth";
import { FEATURE_ACCESS } from "./auth";

export interface SubscriptionPlan {
  id: string;
  name: string;
  tier: SubscriptionTier;
  priceMonthly: number;
  priceYearly: number;
  stripePriceIdMonthly: string | null;
  stripePriceIdYearly: string | null;
  features: FeatureAccess;
  description: string;
  highlighted: boolean;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: "free",
    name: "Free",
    tier: "free",
    priceMonthly: 0,
    priceYearly: 0,
    stripePriceIdMonthly: null,
    stripePriceIdYearly: null,
    features: FEATURE_ACCESS.free,
    description: "Get started with basic prediction market tracking",
    highlighted: false,
  },
  {
    id: "pro",
    name: "Pro",
    tier: "pro",
    priceMonthly: 29,
    priceYearly: 290,
    stripePriceIdMonthly: process.env.STRIPE_PRO_MONTHLY_PRICE_ID || null,
    stripePriceIdYearly: process.env.STRIPE_PRO_YEARLY_PRICE_ID || null,
    features: FEATURE_ACCESS.pro,
    description: "Full access to all features for serious traders",
    highlighted: true,
  },
];

export function getPlanById(planId: string): SubscriptionPlan | undefined {
  return SUBSCRIPTION_PLANS.find((plan) => plan.id === planId);
}

export function getPlanByTier(tier: SubscriptionTier): SubscriptionPlan | undefined {
  return SUBSCRIPTION_PLANS.find((plan) => plan.tier === tier);
}

export interface SubscriptionInfo {
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  features: FeatureAccess;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

export function isSubscriptionActive(status: SubscriptionStatus | null): boolean {
  return status === "active" || status === "trialing";
}

export function canAccessProFeatures(
  tier: SubscriptionTier,
  status: SubscriptionStatus | null,
  isGifted?: boolean,
  giftExpiresAt?: Date | null
): boolean {
  // Check if user has an active gift subscription
  if (isGifted && tier === "pro") {
    if (!giftExpiresAt) return true; // No expiry = permanent gift
    return new Date() < new Date(giftExpiresAt);
  }
  
  if (tier === "free") return false;
  if (tier === "pro") {
    return isSubscriptionActive(status) || status === "past_due";
  }
  return false;
}

// Gift duration options in days
export type GiftDuration = 30 | 90 | 365 | -1; // -1 = unlimited

export interface GiftProRequest {
  userId: string;
  duration: GiftDuration;
  notes?: string;
}

export interface GiftProResponse {
  success: boolean;
  user: {
    id: string;
    email: string | null;
    subscriptionTier: SubscriptionTier;
    giftExpiresAt: Date | null;
  };
}

export interface CreateCheckoutSessionRequest {
  planId: string;
  billingInterval: "monthly" | "yearly";
  successUrl: string;
  cancelUrl: string;
}

export interface CreateCheckoutSessionResponse {
  checkoutUrl: string;
  sessionId: string;
}

export interface CancelSubscriptionResponse {
  success: boolean;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date | null;
}

export interface ReactivateSubscriptionResponse {
  success: boolean;
  status: SubscriptionStatus;
}

export type StripeWebhookEvent =
  | "checkout.session.completed"
  | "customer.subscription.created"
  | "customer.subscription.updated"
  | "customer.subscription.deleted"
  | "invoice.payment_succeeded"
  | "invoice.payment_failed";
