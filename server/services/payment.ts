/**
 * @file server/services/payment.ts
 * @description Stripe payment integration service for MarketPulse.
 * 
 * This module handles all Stripe-related operations:
 * - Stripe client initialization via Replit connection API
 * - Customer creation and management
 * - Checkout session creation for subscriptions
 * - Subscription cancellation and reactivation
 * 
 * The service uses the Replit Stripe integration which automatically
 * handles credential management and environment switching.
 */

import type { User, SubscriptionStatus, SubscriptionTier } from "@shared/models/auth";
import { FEATURE_ACCESS } from "@shared/models/auth";
import {
  SUBSCRIPTION_PLANS,
  getPlanById,
  isSubscriptionActive,
  type CreateCheckoutSessionRequest,
  type CreateCheckoutSessionResponse,
  type CancelSubscriptionResponse,
  type SubscriptionInfo,
} from "@shared/models/subscription";
import { storage } from "../storage";
import { 
  getUncachableStripeClient, 
  isStripeConfigured as checkStripeConfigured 
} from "../stripeClient";

/**
 * Checks if Stripe is configured via Replit connection.
 * 
 * @returns Promise<boolean> - True if Stripe credentials are available
 */
export async function isStripeConfigured(): Promise<boolean> {
  return await checkStripeConfigured();
}

/**
 * Gets a fresh Stripe client instance.
 * Uses Replit connection API for secure credential management.
 * 
 * @returns Promise<Stripe> - Configured Stripe client instance
 */
export async function getStripeClient() {
  return await getUncachableStripeClient();
}

/**
 * Gets or creates a Stripe customer for a user.
 * If the user already has a stripeCustomerId, returns it.
 * Otherwise, creates a new customer and updates the user record.
 * 
 * @param user - The user to get or create a customer for
 * @returns Promise<string> - The Stripe customer ID
 */
export async function getOrCreateStripeCustomer(user: User): Promise<string> {
  if (user.stripeCustomerId) {
    return user.stripeCustomerId;
  }

  const stripe = await getStripeClient();

  const customer = await stripe.customers.create({
    email: user.email || undefined,
    name: [user.firstName, user.lastName].filter(Boolean).join(" ") || undefined,
    metadata: {
      userId: user.id,
    },
  });

  await storage.upsertUser({
    ...user,
    stripeCustomerId: customer.id,
  });

  return customer.id;
}

/**
 * Creates a Stripe Checkout session for subscription purchase.
 * 
 * @param user - The user purchasing the subscription
 * @param request - Checkout request with plan, interval, and redirect URLs
 * @returns Promise<CreateCheckoutSessionResponse> - Session URL and ID
 */
export async function createCheckoutSession(
  user: User,
  request: CreateCheckoutSessionRequest
): Promise<CreateCheckoutSessionResponse> {
  const stripe = await getStripeClient();
  
  const plan = getPlanById(request.planId);

  if (!plan) {
    throw new Error(`Invalid plan: ${request.planId}`);
  }

  const priceId =
    request.billingInterval === "yearly"
      ? plan.stripePriceIdYearly
      : plan.stripePriceIdMonthly;

  if (!priceId) {
    throw new Error(`No Stripe price configured for plan: ${request.planId}`);
  }

  const customerId = await getOrCreateStripeCustomer(user);

  const session = await stripe.checkout.sessions.create({
    customer: customerId,
    mode: "subscription",
    payment_method_types: ["card"],
    line_items: [
      {
        price: priceId,
        quantity: 1,
      },
    ],
    success_url: request.successUrl,
    cancel_url: request.cancelUrl,
    subscription_data: {
      metadata: {
        userId: user.id,
        planId: plan.id,
      },
    },
    metadata: {
      userId: user.id,
      planId: plan.id,
    },
  });

  return {
    checkoutUrl: session.url!,
    sessionId: session.id,
  };
}

/**
 * Cancels a user's subscription at the end of the current billing period.
 * 
 * @param user - The user whose subscription to cancel
 * @returns Promise<CancelSubscriptionResponse> - Cancellation details
 */
export async function cancelSubscription(
  user: User
): Promise<CancelSubscriptionResponse> {
  if (!user.stripeSubscriptionId) {
    throw new Error("No active subscription to cancel");
  }

  const stripe = await getStripeClient();

  const subscription = await stripe.subscriptions.update(
    user.stripeSubscriptionId,
    {
      cancel_at_period_end: true,
    }
  );

  await storage.upsertUser({
    ...user,
    subscriptionStatus: subscription.status as SubscriptionStatus,
  });

  return {
    success: true,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    currentPeriodEnd: new Date((subscription as any).current_period_end * 1000),
  };
}

/**
 * Reactivates a cancelled subscription before it expires.
 * 
 * @param user - The user whose subscription to reactivate
 * @returns Promise<boolean> - True if successful
 */
export async function reactivateSubscription(user: User): Promise<boolean> {
  if (!user.stripeSubscriptionId) {
    throw new Error("No subscription to reactivate");
  }

  const stripe = await getStripeClient();

  const subscription = await stripe.subscriptions.update(
    user.stripeSubscriptionId,
    {
      cancel_at_period_end: false,
    }
  );

  await storage.upsertUser({
    ...user,
    subscriptionStatus: subscription.status as SubscriptionStatus,
  });

  return true;
}

/**
 * Gets detailed subscription information for a user.
 * 
 * @param user - The user to get subscription details for
 * @returns Promise<SubscriptionInfo> - Complete subscription info
 */
export async function getSubscriptionDetails(
  user: User
): Promise<SubscriptionInfo> {
  const tier: SubscriptionTier = user.subscriptionTier || "free";
  const status: SubscriptionStatus = user.subscriptionStatus || null;
  const features = FEATURE_ACCESS[tier];

  let currentPeriodEnd: Date | null = null;
  let cancelAtPeriodEnd = false;

  if (user.stripeSubscriptionId) {
    try {
      const stripeConfigured = await isStripeConfigured();
      if (stripeConfigured) {
        const stripe = await getStripeClient();
        const subscription = await stripe.subscriptions.retrieve(
          user.stripeSubscriptionId
        );
        currentPeriodEnd = new Date((subscription as any).current_period_end * 1000);
        cancelAtPeriodEnd = subscription.cancel_at_period_end;
      }
    } catch (error) {
      console.error("Error fetching subscription from Stripe:", error);
    }
  } else if (user.subscriptionExpiresAt) {
    currentPeriodEnd = user.subscriptionExpiresAt;
  }

  return {
    tier,
    status,
    features,
    currentPeriodEnd,
    cancelAtPeriodEnd,
    stripeCustomerId: user.stripeCustomerId || null,
    stripeSubscriptionId: user.stripeSubscriptionId || null,
  };
}
