/**
 * @file server/services/payment.ts
 * @description Stripe payment integration service for MarketPulse.
 * 
 * This module handles all Stripe-related operations:
 * - Stripe client initialization
 * - Customer creation and management
 * - Checkout session creation for subscriptions
 * - Subscription cancellation and reactivation
 * - Webhook event processing for subscription lifecycle
 * 
 * The service uses lazy loading for the Stripe SDK to avoid errors
 * when Stripe is not configured (development without payment).
 * 
 * @requires STRIPE_SECRET_KEY - Required for Stripe API operations
 * @requires STRIPE_WEBHOOK_SECRET - Required for webhook signature verification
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

// Environment configuration
const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;

/**
 * Checks if Stripe is configured with the required API key.
 * 
 * @returns boolean - True if STRIPE_SECRET_KEY is set
 */
export function isStripeConfigured(): boolean {
  return Boolean(STRIPE_SECRET_KEY);
}

/**
 * Lazily initializes and returns the Stripe client.
 * Throws an error if Stripe is not configured.
 * 
 * @returns Promise<Stripe> - Configured Stripe client instance
 * @throws Error if STRIPE_SECRET_KEY is not set
 */
export async function getStripeClient() {
  if (!STRIPE_SECRET_KEY) {
    throw new Error("Stripe is not configured. Please set STRIPE_SECRET_KEY.");
  }

  // Dynamic import to avoid loading Stripe when not configured
  const Stripe = (await import("stripe")).default;
  return new Stripe(STRIPE_SECRET_KEY);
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
  // Return existing customer ID if available
  if (user.stripeCustomerId) {
    return user.stripeCustomerId;
  }

  const stripe = await getStripeClient();

  // Create new Stripe customer
  const customer = await stripe.customers.create({
    email: user.email || undefined,
    name: [user.firstName, user.lastName].filter(Boolean).join(" ") || undefined,
    metadata: {
      userId: user.id,
    },
  });

  // Update user with Stripe customer ID
  // storage.upsertUser: Updates user record in database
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
 *   - planId: The subscription plan ID (e.g., "pro")
 *   - billingInterval: "monthly" or "yearly"
 *   - successUrl: Redirect URL on successful payment
 *   - cancelUrl: Redirect URL on cancelled checkout
 * @returns Promise<CreateCheckoutSessionResponse> - Session URL and ID
 * @throws Error if plan is invalid or price not configured
 */
export async function createCheckoutSession(
  user: User,
  request: CreateCheckoutSessionRequest
): Promise<CreateCheckoutSessionResponse> {
  const stripe = await getStripeClient();
  
  // getPlanById: Finds subscription plan by ID from SUBSCRIPTION_PLANS
  const plan = getPlanById(request.planId);

  if (!plan) {
    throw new Error(`Invalid plan: ${request.planId}`);
  }

  // Select price ID based on billing interval
  const priceId =
    request.billingInterval === "yearly"
      ? plan.stripePriceIdYearly
      : plan.stripePriceIdMonthly;

  if (!priceId) {
    throw new Error(`No Stripe price configured for plan: ${request.planId}`);
  }

  const customerId = await getOrCreateStripeCustomer(user);

  // Create Stripe checkout session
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
 * The user retains access until the period ends.
 * 
 * @param user - The user whose subscription to cancel
 * @returns Promise<CancelSubscriptionResponse> - Cancellation details
 * @throws Error if user has no active subscription
 */
export async function cancelSubscription(
  user: User
): Promise<CancelSubscriptionResponse> {
  if (!user.stripeSubscriptionId) {
    throw new Error("No active subscription to cancel");
  }

  const stripe = await getStripeClient();

  // Set subscription to cancel at period end (not immediately)
  const subscription = await stripe.subscriptions.update(
    user.stripeSubscriptionId,
    {
      cancel_at_period_end: true,
    }
  );

  // Update user's subscription status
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
 * Removes the cancel_at_period_end flag.
 * 
 * @param user - The user whose subscription to reactivate
 * @returns Promise<boolean> - True if successful
 * @throws Error if user has no subscription to reactivate
 */
export async function reactivateSubscription(user: User): Promise<boolean> {
  if (!user.stripeSubscriptionId) {
    throw new Error("No subscription to reactivate");
  }

  const stripe = await getStripeClient();

  // Remove cancellation flag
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
 * Fetches current period end and cancellation status from Stripe.
 * 
 * @param user - The user to get subscription details for
 * @returns Promise<SubscriptionInfo> - Complete subscription info
 */
export async function getSubscriptionDetails(
  user: User
): Promise<SubscriptionInfo> {
  const tier: SubscriptionTier = user.subscriptionTier || "free";
  const status: SubscriptionStatus = user.subscriptionStatus || null;
  // FEATURE_ACCESS: Maps tier to available features
  const features = FEATURE_ACCESS[tier];

  let currentPeriodEnd: Date | null = null;
  let cancelAtPeriodEnd = false;

  // Fetch live data from Stripe if available
  if (user.stripeSubscriptionId && isStripeConfigured()) {
    try {
      const stripe = await getStripeClient();
      const subscription = await stripe.subscriptions.retrieve(
        user.stripeSubscriptionId
      );
      currentPeriodEnd = new Date((subscription as any).current_period_end * 1000);
      cancelAtPeriodEnd = subscription.cancel_at_period_end;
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

/**
 * Handles incoming Stripe webhook events.
 * Verifies signature and processes subscription lifecycle events.
 * 
 * Supported events:
 * - checkout.session.completed: New subscription created
 * - customer.subscription.updated: Subscription status changed
 * - customer.subscription.deleted: Subscription cancelled
 * - invoice.payment_failed: Payment failed, subscription past due
 * 
 * @param payload - Raw webhook request body
 * @param signature - Stripe-Signature header value
 * @returns Promise<{ received: boolean; type?: string; error?: string }>
 */
export async function handleWebhookEvent(
  payload: string,
  signature: string
): Promise<{ received: boolean; type?: string; error?: string }> {
  if (!STRIPE_WEBHOOK_SECRET) {
    return { received: false, error: "Webhook secret not configured" };
  }

  const stripe = await getStripeClient();

  // Verify webhook signature
  let event;
  try {
    event = stripe.webhooks.constructEvent(
      payload,
      signature,
      STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return { received: false, error: "Invalid signature" };
  }

  console.log(`Processing webhook event: ${event.type}`);

  // Process event based on type
  switch (event.type) {
    // Checkout completed - activate subscription
    case "checkout.session.completed": {
      const session = event.data.object;
      const userId = session.metadata?.userId;
      const subscriptionId = session.subscription as string;

      if (userId && subscriptionId) {
        const user = await storage.getUser(userId);
        if (user) {
          const subscription = await stripe.subscriptions.retrieve(subscriptionId);
          await storage.upsertUser({
            ...user,
            stripeSubscriptionId: subscriptionId,
            subscriptionTier: "pro",
            subscriptionStatus: subscription.status as SubscriptionStatus,
            subscriptionExpiresAt: new Date((subscription as any).current_period_end * 1000),
          });
        }
      }
      break;
    }

    // Subscription updated - sync status
    case "customer.subscription.updated": {
      const subscription = event.data.object;
      const customerId = subscription.customer as string;

      const users = await findUserByStripeCustomerId(customerId);
      if (users) {
        // isSubscriptionActive: Checks if status is active or trialing
        const tier: SubscriptionTier = isSubscriptionActive(subscription.status as SubscriptionStatus)
          ? "pro"
          : "free";
        await storage.upsertUser({
          ...users,
          subscriptionTier: tier,
          subscriptionStatus: subscription.status as SubscriptionStatus,
          subscriptionExpiresAt: new Date((subscription as any).current_period_end * 1000),
        });
      }
      break;
    }

    // Subscription deleted - revert to free
    case "customer.subscription.deleted": {
      const subscription = event.data.object;
      const customerId = subscription.customer as string;

      const user = await findUserByStripeCustomerId(customerId);
      if (user) {
        await storage.upsertUser({
          ...user,
          subscriptionTier: "free",
          subscriptionStatus: "canceled",
          stripeSubscriptionId: null,
        });
      }
      break;
    }

    // Payment failed - mark as past due
    case "invoice.payment_failed": {
      const invoice = event.data.object;
      const customerId = invoice.customer as string;

      const user = await findUserByStripeCustomerId(customerId);
      if (user) {
        await storage.upsertUser({
          ...user,
          subscriptionStatus: "past_due",
        });
      }
      break;
    }

    default:
      console.log(`Unhandled webhook event type: ${event.type}`);
  }

  return { received: true, type: event.type };
}

/**
 * Finds a user by their Stripe customer ID.
 * Used to map webhook events back to users.
 * 
 * @param customerId - The Stripe customer ID
 * @returns Promise<User | undefined> - The user or undefined
 */
async function findUserByStripeCustomerId(
  customerId: string
): Promise<User | undefined> {
  // storage.getUserByStripeCustomerId: Finds user by Stripe customer ID
  return storage.getUserByStripeCustomerId(customerId);
}
