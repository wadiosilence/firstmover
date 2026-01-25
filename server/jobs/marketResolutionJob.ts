/**
 * @file server/jobs/marketResolutionJob.ts
 * @description Background job for checking and updating resolved markets.
 * 
 * This job runs periodically to:
 * - Check for newly resolved markets on Polymarket and Kalshi
 * - Update the markets table with resolution status
 * - Store outcome data in market_outcomes table
 * 
 * Note: In production, this would integrate with the actual Polymarket/Kalshi APIs.
 * Currently using demo implementation for development.
 */

import { storage } from "../storage";
import type { Platform } from "@shared/schema";

const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24 hours

let isRunning = false;
let intervalId: NodeJS.Timeout | null = null;

/**
 * Checks for resolved markets on a specific platform.
 * In production, this would call the actual platform APIs.
 * 
 * @param platform - The platform to check (polymarket or kalshi)
 */
async function checkResolvedMarketsForPlatform(platform: Platform): Promise<void> {
  console.log(`[market-resolution] Checking resolved markets on ${platform}...`);
  
  try {
    const unresolvedMarkets = await storage.getUnresolvedMarkets(platform);
    console.log(`[market-resolution] Found ${unresolvedMarkets.length} unresolved markets on ${platform}`);
    
    // In production, you would:
    // 1. Call Polymarket/Kalshi API to get resolution status
    // 2. For each resolved market, call storage.resolveMarket()
    // 
    // Example API integration (pseudo-code):
    // for (const market of unresolvedMarkets) {
    //   const apiResult = await polymarketApi.getMarketStatus(market.id);
    //   if (apiResult.isResolved) {
    //     await storage.resolveMarket(market.id, {
    //       winningOutcome: apiResult.winningOutcome,
    //       resolvedAt: new Date(apiResult.resolvedAt),
    //       resolutionSource: 'api'
    //     });
    //   }
    // }
    
  } catch (error) {
    console.error(`[market-resolution] Error checking ${platform}:`, error);
  }
}

/**
 * Main job function that checks all platforms for resolved markets.
 */
async function runResolutionCheck(): Promise<void> {
  if (isRunning) {
    console.log("[market-resolution] Job already running, skipping...");
    return;
  }
  
  isRunning = true;
  console.log("[market-resolution] Starting market resolution check...");
  
  try {
    await checkResolvedMarketsForPlatform("polymarket");
    await checkResolvedMarketsForPlatform("kalshi");
    console.log("[market-resolution] Resolution check complete");
  } catch (error) {
    console.error("[market-resolution] Error during resolution check:", error);
  } finally {
    isRunning = false;
  }
}

/**
 * Starts the background job with periodic execution.
 * Should be called once during server startup.
 */
export function startMarketResolutionJob(): void {
  console.log("[market-resolution] Starting market resolution background job...");
  
  // Run immediately on startup
  runResolutionCheck();
  
  // Then run every 24 hours
  intervalId = setInterval(runResolutionCheck, CHECK_INTERVAL_MS);
  
  console.log(`[market-resolution] Job scheduled to run every ${CHECK_INTERVAL_MS / (60 * 60 * 1000)} hours`);
}

/**
 * Stops the background job.
 * Should be called during graceful shutdown.
 */
export function stopMarketResolutionJob(): void {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
    console.log("[market-resolution] Background job stopped");
  }
}

/**
 * Manually triggers a resolution check.
 * Useful for testing or admin-triggered refreshes.
 */
export async function triggerResolutionCheck(): Promise<void> {
  await runResolutionCheck();
}
