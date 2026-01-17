/**
 * @file shared/models/subscription.ts
 * @description Subscription and payment system types for MarketPulse.
 * 
 * This module defines:
 * - Subscription plan configurations
 * - Stripe integration types (checkout, webhooks)
 * - Gift subscription types for admin functionality
 * - Utility functions for subscription status checks
 * 
 * The payment system supports:
 * - Monthly and yearly billing
 * - Stripe Checkout integration
 * - Subscription lifecycle management
 * - Admin gifting capabilities
 */

import type { SubscriptionTier, SubscriptionStatus, FeatureAccess } from "./auth";
import { FEATURE_ACCESS } from "./auth";

// ============================================
// SUBSCRIPTION PLANS
// ============================================

/**
 * Subscription plan definition.
 * Defines pricing, features, and Stripe price IDs.
 */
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

/**
 * Available subscription plans.
 * Stripe price IDs are loaded from environment variables.
 */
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

/**
 * Finds a subscription plan by its ID.
 * 
 * @param planId - The plan ID to search for
 * @returns The matching plan or undefined
 */
export function getPlanById(planId: string): SubscriptionPlan | undefined {
  return SUBSCRIPTION_PLANS.find((plan) => plan.id === planId);
}

/**
 * Finds a subscription plan by its tier.
 * 
 * @param tier - The subscription tier to search for
 * @returns The matching plan or undefined
 */
export function getPlanByTier(tier: SubscriptionTier): SubscriptionPlan | undefined {
  return SUBSCRIPTION_PLANS.find((plan) => plan.tier === tier);
}

// ============================================
// SUBSCRIPTION INFO TYPES
// ============================================

/**
 * Current subscription information for a user.
 */
export interface SubscriptionInfo {
  tier: SubscriptionTier;
  status: SubscriptionStatus;
  features: FeatureAccess;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

// ============================================
// SUBSCRIPTION STATUS UTILITIES
// ============================================

/**
 * Checks if a subscription status indicates an active subscription.
 * 
 * @param status - The subscription status to check
 * @returns True if the subscription is active or trialing
 */
export function isSubscriptionActive(status: SubscriptionStatus | null): boolean {
  return status === "active" || status === "trialing";
}

/**
 * Determines if a user can access Pro features.
 * Accounts for paid subscriptions and gifted access.
 * 
 * @param tier - The user's subscription tier
 * @param status - The subscription status
 * @param isGifted - Whether the subscription was gifted
 * @param giftExpiresAt - When the gift expires (null = never)
 * @returns True if the user can access Pro features
 */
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
    // Allow access if subscription is active or in grace period
    return isSubscriptionActive(status) || status === "past_due";
  }
  return false;
}

// ============================================
// GIFT SUBSCRIPTION TYPES
// ============================================

/**
 * Gift duration options in days.
 * -1 indicates unlimited/permanent access.
 */
export type GiftDuration = 30 | 90 | 365 | -1;

/**
 * Request body for gifting Pro access.
 */
export interface GiftProRequest {
  userId: string;
  duration: GiftDuration;
  notes?: string;
}

/**
 * Response after gifting Pro access.
 */
export interface GiftProResponse {
  success: boolean;
  user: {
    id: string;
    email: string | null;
    subscriptionTier: SubscriptionTier;
    giftExpiresAt: Date | null;
  };
}

// ============================================
// STRIPE CHECKOUT TYPES
// ============================================

/**
 * Request body for creating a Stripe checkout session.
 */
export interface CreateCheckoutSessionRequest {
  planId: string;
  billingInterval: "monthly" | "yearly";
  successUrl: string;
  cancelUrl: string;
}

/**
 * Response after creating a Stripe checkout session.
 */
export interface CreateCheckoutSessionResponse {
  checkoutUrl: string;
  sessionId: string;
}

/**
 * Response after canceling a subscription.
 */
export interface CancelSubscriptionResponse {
  success: boolean;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: Date | null;
}

/**
 * Response after reactivating a subscription.
 */
export interface ReactivateSubscriptionResponse {
  success: boolean;
  status: SubscriptionStatus;
}

// ============================================
// STRIPE WEBHOOK TYPES
// ============================================

/**
 * Stripe webhook event types handled by the application.
 */
export type StripeWebhookEvent =
  | "checkout.session.completed"
  | "customer.subscription.created"
  | "customer.subscription.updated"
  | "customer.subscription.deleted"
  | "invoice.payment_succeeded"
  | "invoice.payment_failed";
