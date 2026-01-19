/**
 * @file server/stripeClient.ts
 * @description Stripe client initialization using Replit connection API.
 * 
 * This module provides:
 * - Credential fetching from Replit's secure connection API
 * - Uncachable Stripe client for API operations
 * - StripeSync singleton for webhook processing and data sync
 * 
 * IMPORTANT: Never cache the Stripe client - always get a fresh instance.
 * The Replit connection API handles credential rotation automatically.
 */

import Stripe from 'stripe';

let connectionSettings: any;

/**
 * Fetches Stripe credentials from Replit connection API.
 * Automatically selects development or production keys based on deployment status.
 * 
 * @returns Promise<{ publishableKey: string, secretKey: string }>
 * @throws Error if credentials cannot be fetched
 */
async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? 'repl ' + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
      ? 'depl ' + process.env.WEB_REPL_RENEWAL
      : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  const connectorName = 'stripe';
  const isProduction = process.env.REPLIT_DEPLOYMENT === '1';
  const targetEnvironment = isProduction ? 'production' : 'development';

  const url = new URL(`https://${hostname}/api/v2/connection`);
  url.searchParams.set('include_secrets', 'true');
  url.searchParams.set('connector_names', connectorName);
  url.searchParams.set('environment', targetEnvironment);

  const response = await fetch(url.toString(), {
    headers: {
      'Accept': 'application/json',
      'X_REPLIT_TOKEN': xReplitToken
    }
  });

  const data = await response.json();
  
  connectionSettings = data.items?.[0];

  if (!connectionSettings || (!connectionSettings.settings.publishable || !connectionSettings.settings.secret)) {
    throw new Error(`Stripe ${targetEnvironment} connection not found`);
  }

  return {
    publishableKey: connectionSettings.settings.publishable,
    secretKey: connectionSettings.settings.secret,
  };
}

/**
 * Gets a fresh Stripe client instance.
 * WARNING: Never cache this client - always call this function again.
 * 
 * @returns Promise<Stripe> - Fresh Stripe client instance
 */
export async function getUncachableStripeClient() {
  const { secretKey } = await getCredentials();

  return new Stripe(secretKey, {
    apiVersion: '2025-11-17.clover',
  });
}

/**
 * Gets the Stripe publishable key for client-side operations.
 * 
 * @returns Promise<string> - Stripe publishable key
 */
export async function getStripePublishableKey() {
  const { publishableKey } = await getCredentials();
  return publishableKey;
}

/**
 * Gets the Stripe secret key for server-side operations.
 * 
 * @returns Promise<string> - Stripe secret key
 */
export async function getStripeSecretKey() {
  const { secretKey } = await getCredentials();
  return secretKey;
}

let stripeSync: any = null;

/**
 * Gets the StripeSync singleton for webhook processing and data sync.
 * Creates the instance on first call, reuses on subsequent calls.
 * 
 * @returns Promise<StripeSync> - StripeSync instance
 */
export async function getStripeSync() {
  if (!stripeSync) {
    const { StripeSync } = await import('stripe-replit-sync');
    const secretKey = await getStripeSecretKey();

    stripeSync = new StripeSync({
      poolConfig: {
        connectionString: process.env.DATABASE_URL!,
        max: 2,
      },
      stripeSecretKey: secretKey,
    });
  }
  return stripeSync;
}

/**
 * Checks if Stripe is properly configured via Replit connection.
 * 
 * @returns Promise<boolean> - True if Stripe credentials are available
 */
export async function isStripeConfigured(): Promise<boolean> {
  try {
    await getCredentials();
    return true;
  } catch {
    return false;
  }
}
