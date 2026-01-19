/**
 * @file scripts/seed-stripe-products.ts
 * @description Creates MarketPulse Pro subscription product and prices in Stripe.
 * 
 * Run this script in development to set up the Pro subscription:
 * npx tsx scripts/seed-stripe-products.ts
 * 
 * The script creates:
 * - MarketPulse Pro product with feature metadata
 * - Monthly price ($29/month)
 * - Yearly price ($290/year - 2 months free)
 * 
 * Stripe webhooks (via stripe-replit-sync) automatically sync
 * these to the local database's stripe schema.
 */

import { getUncachableStripeClient } from '../server/stripeClient';

async function seedProducts() {
  console.log('Connecting to Stripe...');
  const stripe = await getUncachableStripeClient();
  
  // Check if Pro product already exists
  console.log('Checking for existing Pro product...');
  const existingProducts = await stripe.products.search({ 
    query: "name:'MarketPulse Pro'" 
  });
  
  if (existingProducts.data.length > 0) {
    console.log('MarketPulse Pro product already exists:', existingProducts.data[0].id);
    
    // List existing prices
    const prices = await stripe.prices.list({ 
      product: existingProducts.data[0].id,
      active: true 
    });
    
    console.log('\nExisting prices:');
    prices.data.forEach(price => {
      const interval = price.recurring?.interval || 'one-time';
      const amount = (price.unit_amount || 0) / 100;
      console.log(`  - ${price.id}: $${amount}/${interval}`);
    });
    
    return;
  }

  // Create the Pro product
  console.log('Creating MarketPulse Pro product...');
  const product = await stripe.products.create({
    name: 'MarketPulse Pro',
    description: 'Full access to MarketPulse prediction market intelligence platform',
    metadata: {
      tier: 'pro',
      features: JSON.stringify([
        'Fresh accounts filter (0-48h)',
        'Up to 50 custom alerts',
        'Real-time bet feed',
        'CSV export',
        'Wallet clustering visualization',
        'Alert backtesting',
        'Email notifications',
        'API access'
      ]),
    },
  });
  console.log('Created product:', product.id);

  // Create monthly price ($29/month)
  console.log('Creating monthly price...');
  const monthlyPrice = await stripe.prices.create({
    product: product.id,
    unit_amount: 2900, // $29.00 in cents
    currency: 'usd',
    recurring: { interval: 'month' },
    metadata: {
      billing_interval: 'monthly',
    },
  });
  console.log('Created monthly price:', monthlyPrice.id);

  // Create yearly price ($290/year - 2 months free)
  console.log('Creating yearly price...');
  const yearlyPrice = await stripe.prices.create({
    product: product.id,
    unit_amount: 29000, // $290.00 in cents
    currency: 'usd',
    recurring: { interval: 'year' },
    metadata: {
      billing_interval: 'yearly',
      savings: '2 months free',
    },
  });
  console.log('Created yearly price:', yearlyPrice.id);

  console.log('\n=== Stripe Products Created Successfully ===');
  console.log('Product ID:', product.id);
  console.log('Monthly Price ID:', monthlyPrice.id);
  console.log('Yearly Price ID:', yearlyPrice.id);
  console.log('\nThese IDs will be synced to your database automatically.');
  console.log('Update shared/models/subscription.ts with these price IDs:');
  console.log(`  stripePriceIdMonthly: "${monthlyPrice.id}",`);
  console.log(`  stripePriceIdYearly: "${yearlyPrice.id}",`);
}

seedProducts().catch(console.error);
