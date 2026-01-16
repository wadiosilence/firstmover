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

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;

export function isStripeConfigured(): boolean {
  return Boolean(STRIPE_SECRET_KEY);
}

export async function getStripeClient() {
  if (!STRIPE_SECRET_KEY) {
    throw new Error("Stripe is not configured. Please set STRIPE_SECRET_KEY.");
  }

  const Stripe = (await import("stripe")).default;
  return new Stripe(STRIPE_SECRET_KEY);
}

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

export async function getSubscriptionDetails(
  user: User
): Promise<SubscriptionInfo> {
  const tier: SubscriptionTier = user.subscriptionTier || "free";
  const status: SubscriptionStatus = user.subscriptionStatus || null;
  const features = FEATURE_ACCESS[tier];

  let currentPeriodEnd: Date | null = null;
  let cancelAtPeriodEnd = false;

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

export async function handleWebhookEvent(
  payload: string,
  signature: string
): Promise<{ received: boolean; type?: string; error?: string }> {
  if (!STRIPE_WEBHOOK_SECRET) {
    return { received: false, error: "Webhook secret not configured" };
  }

  const stripe = await getStripeClient();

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

  switch (event.type) {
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

    case "customer.subscription.updated": {
      const subscription = event.data.object;
      const customerId = subscription.customer as string;

      const users = await findUserByStripeCustomerId(customerId);
      if (users) {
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

async function findUserByStripeCustomerId(
  customerId: string
): Promise<User | undefined> {
  return storage.getUserByStripeCustomerId(customerId);
}
