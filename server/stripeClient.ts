/**
 * @file server/stripeClient.ts
 * @description Stripe client initialization with dual-mode support.
 * 
 * This module provides:
 * - Primary: Credential fetching from Replit's secure connection API
 * - Fallback: Environment variable support for self-hosted deployments
 * - Uncachable Stripe client for API operations
 * - StripeSync singleton for webhook processing and data sync
 * 
 * PORTABILITY: This code works both on Replit and when self-hosted.
 * On Replit, it uses the secure connection API for automatic credential management.
 * When self-hosted, set STRIPE_SECRET_KEY and STRIPE_PUBLISHABLE_KEY env vars.
 */

import Stripe from 'stripe';

let connectionSettings: any;
let credentialsCache: { publishableKey: string; secretKey: string } | null = null;

/**
 * Fetches Stripe credentials from Replit connection API.
 * Automatically selects development or production keys based on deployment status.
 * 
 * @returns Promise<{ publishableKey: string, secretKey: string }>
 * @throws Error if credentials cannot be fetched
 */
async function getCredentialsFromReplit() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? 'repl ' + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
      ? 'depl ' + process.env.WEB_REPL_RENEWAL
      : null;

  if (!hostname || !xReplitToken) {
    throw new Error('Replit connection environment not available');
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

  if (!response.ok) {
    throw new Error(`Replit connection API returned ${response.status}`);
  }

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
 * Fetches Stripe credentials from environment variables.
 * Used as fallback when running outside Replit.
 * 
 * @returns { publishableKey: string, secretKey: string }
 * @throws Error if required environment variables are missing
 */
function getCredentialsFromEnv() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;

  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY environment variable not set');
  }

  return {
    publishableKey: publishableKey || '',
    secretKey,
  };
}

/**
 * Gets Stripe credentials using the best available method.
 * Priority: 1) Replit connection API  2) Environment variables
 * 
 * @returns Promise<{ publishableKey: string, secretKey: string }>
 */
async function getCredentials() {
  try {
    return await getCredentialsFromReplit();
  } catch (replitError) {
    try {
      const envCreds = getCredentialsFromEnv();
      console.log('[stripe] Using environment variable credentials (self-hosted mode)');
      return envCreds;
    } catch (envError) {
      throw new Error(
        'Stripe not configured. Either connect Stripe in Replit, or set STRIPE_SECRET_KEY environment variable.'
      );
    }
  }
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
 * Note: StripeSync is Replit-specific. When self-hosted, you'll need
 * to handle webhooks manually or use a different solution.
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
 * Checks if Stripe is properly configured (via Replit or env vars).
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

/**
 * Returns which credential source is being used.
 * Useful for debugging and admin panels.
 * 
 * @returns Promise<'replit' | 'env' | 'none'>
 */
export async function getCredentialSource(): Promise<'replit' | 'env' | 'none'> {
  try {
    await getCredentialsFromReplit();
    return 'replit';
  } catch {
    try {
      getCredentialsFromEnv();
      return 'env';
    } catch {
      return 'none';
    }
  }
}
