/**
 * @file server/webhookHandlers.ts
 * @description Stripe webhook handler for processing payment events.
 * 
 * This module handles Stripe webhook events by delegating to stripe-replit-sync.
 * The sync library automatically processes events and updates the local database.
 * 
 * Custom business logic (like updating user subscription status) should be
 * handled separately by querying the synced stripe schema tables.
 */

import { getStripeSync } from './stripeClient';
import { storage } from './storage';
import type { SubscriptionStatus } from '@shared/models/auth';

export class WebhookHandlers {
  /**
   * Processes incoming Stripe webhook events.
   * 
   * @param payload - Raw webhook request body as Buffer
   * @param signature - Stripe-Signature header value
   * @throws Error if payload is not a Buffer (indicates middleware ordering issue)
   */
  static async processWebhook(payload: Buffer, signature: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        'STRIPE WEBHOOK ERROR: Payload must be a Buffer. ' +
        'Received type: ' + typeof payload + '. ' +
        'This usually means express.json() parsed the body before reaching this handler. ' +
        'FIX: Ensure webhook route is registered BEFORE app.use(express.json()).'
      );
    }

    const sync = await getStripeSync();
    
    // Process webhook and sync to database
    await sync.processWebhook(payload, signature);
    
    // Handle custom business logic after sync
    await WebhookHandlers.handleBusinessLogic(payload, signature);
  }

  /**
   * Handles custom business logic after Stripe sync.
   * Updates user subscription tier based on subscription status changes.
   * 
   * @param payload - Raw webhook payload
   * @param signature - Stripe signature for verification
   */
  private static async handleBusinessLogic(payload: Buffer, signature: string): Promise<void> {
    try {
      const { getUncachableStripeClient } = await import('./stripeClient');
      const stripe = await getUncachableStripeClient();
      
      // Get the managed webhook secret from StripeSync
      const sync = await getStripeSync();
      const webhooks = await stripe.webhookEndpoints.list({ limit: 10 });
      const managedWebhook = webhooks.data.find(w => w.url?.includes('/api/stripe/webhook'));
      
      if (!managedWebhook) {
        console.log('No managed webhook found, skipping business logic');
        return;
      }

      // Parse the event
      let event;
      try {
        // For managed webhooks, stripe-replit-sync handles signature verification
        // We can parse the payload directly since it was already verified
        event = JSON.parse(payload.toString());
      } catch (err) {
        console.error('Failed to parse webhook payload:', err);
        return;
      }

      console.log(`Processing business logic for: ${event.type}`);

      switch (event.type) {
        case 'checkout.session.completed': {
          const session = event.data.object;
          const userId = session.metadata?.userId;
          const subscriptionId = session.subscription;

          if (userId && subscriptionId) {
            const user = await storage.getUser(userId);
            if (user) {
              // Update user with Pro subscription
              await storage.upsertUser({
                ...user,
                stripeSubscriptionId: subscriptionId,
                subscriptionTier: 'pro',
                subscriptionStatus: 'active' as SubscriptionStatus,
              });
              console.log(`User ${userId} upgraded to Pro`);
            }
          }
          break;
        }

        case 'customer.subscription.updated': {
          const subscription = event.data.object;
          const customerId = subscription.customer;
          
          const user = await storage.getUserByStripeCustomerId(customerId);
          if (user) {
            const isActive = ['active', 'trialing'].includes(subscription.status);
            await storage.upsertUser({
              ...user,
              subscriptionTier: isActive ? 'pro' : 'free',
              subscriptionStatus: subscription.status as SubscriptionStatus,
              subscriptionExpiresAt: new Date(subscription.current_period_end * 1000),
            });
            console.log(`User ${user.id} subscription updated to ${subscription.status}`);
          }
          break;
        }

        case 'customer.subscription.deleted': {
          const subscription = event.data.object;
          const customerId = subscription.customer;
          
          const user = await storage.getUserByStripeCustomerId(customerId);
          if (user) {
            await storage.upsertUser({
              ...user,
              subscriptionTier: 'free',
              subscriptionStatus: 'canceled' as SubscriptionStatus,
              stripeSubscriptionId: null,
            });
            console.log(`User ${user.id} subscription cancelled`);
          }
          break;
        }

        case 'invoice.payment_failed': {
          const invoice = event.data.object;
          const customerId = invoice.customer;
          
          const user = await storage.getUserByStripeCustomerId(customerId);
          if (user) {
            await storage.upsertUser({
              ...user,
              subscriptionStatus: 'past_due' as SubscriptionStatus,
            });
            console.log(`User ${user.id} payment failed, marked as past_due`);
          }
          break;
        }

        default:
          // Other events handled by stripe-replit-sync automatically
          break;
      }
    } catch (error) {
      console.error('Error in webhook business logic:', error);
      // Don't throw - the webhook was already processed by stripe-replit-sync
    }
  }
}
