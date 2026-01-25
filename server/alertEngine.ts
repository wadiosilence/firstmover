/**
 * @file server/alertEngine.ts
 * @description Alert evaluation engine for the MarketPulse platform.
 * 
 * This module handles the evaluation of user-defined alerts against incoming bets.
 * It supports compound conditions (AND logic) with various condition types:
 * - Platform filtering (Polymarket, Kalshi)
 * - Market category filtering
 * - Account age thresholds (in hours)
 * - Bet amount thresholds
 * - Specific market or user targeting
 * 
 * When a bet matches all conditions of an alert, a notification is created
 * and stored for the user to view.
 */

import { storage } from "./storage";
import type { Bet, AlertWithConditions, AlertCondition, Platform } from "@shared/schema";
import { randomUUID } from "crypto";
import { sendAlertNotification } from "./services/email";

/**
 * Evaluates a single alert condition against a bet.
 * 
 * @param condition - The alert condition to evaluate
 *   - conditionType: Type of condition (platform, category, accountAgeHours, betAmount, marketId, userId)
 *   - comparator: Comparison operator (equals, notEquals, lessThan, greaterThan, etc.)
 *   - value: The value to compare against
 * @param bet - The bet to evaluate against
 * @param market - Optional market data for category conditions
 * @returns boolean - True if the condition is satisfied, false otherwise
 * 
 * @example
 * // Check if bet is on Polymarket
 * evaluateCondition({ conditionType: "platform", comparator: "equals", value: "polymarket" }, bet);
 */
function evaluateCondition(condition: AlertCondition, bet: Bet, market?: { category?: string | null }): boolean {
  const { conditionType, comparator, value } = condition;
  
  switch (conditionType) {
    // Platform condition: matches bet platform against target
    case "platform": {
      const betPlatform = bet.platform.toLowerCase();
      const targetPlatform = value.toLowerCase();
      if (comparator === "equals") {
        return betPlatform === targetPlatform;
      }
      if (comparator === "notEquals") {
        return betPlatform !== targetPlatform;
      }
      return false;
    }
    
    // Category condition: matches market category against target
    case "category": {
      const category = market?.category?.toLowerCase() || "";
      const targetCategory = value.toLowerCase();
      
      if (comparator === "equals") {
        return category === targetCategory;
      }
      if (comparator === "notEquals") {
        return category !== targetCategory;
      }
      return false;
    }
    
    // Account age condition: compares account age in hours against threshold
    case "accountAgeHours": {
      // Convert days to hours for comparison
      const accountAgeHours = (bet.accountAgeDays || 0) * 24;
      const threshold = parseFloat(value);
      
      switch (comparator) {
        case "lessThan":
          return accountAgeHours < threshold;
        case "lessThanOrEqual":
          return accountAgeHours <= threshold;
        case "greaterThan":
          return accountAgeHours > threshold;
        case "greaterThanOrEqual":
          return accountAgeHours >= threshold;
        case "equals":
          return accountAgeHours === threshold;
        default:
          return false;
      }
    }
    
    // Bet amount condition: compares bet amount against threshold
    case "betAmount": {
      const threshold = parseFloat(value);
      
      switch (comparator) {
        case "lessThan":
          return bet.amount < threshold;
        case "lessThanOrEqual":
          return bet.amount <= threshold;
        case "greaterThan":
          return bet.amount > threshold;
        case "greaterThanOrEqual":
          return bet.amount >= threshold;
        case "equals":
          return bet.amount === threshold;
        default:
          return false;
      }
    }
    
    // Market ID condition: matches specific market
    case "marketId": {
      if (comparator === "equals") {
        return bet.marketId === value;
      }
      return false;
    }
    
    // User ID condition: matches specific user
    case "userId": {
      if (comparator === "equals") {
        return bet.userId === value;
      }
      return false;
    }
    
    default:
      return false;
  }
}

/**
 * Evaluates all conditions of an alert against a bet using AND logic.
 * All conditions must be satisfied for the alert to match.
 * 
 * @param alert - The alert with its conditions to evaluate
 * @param bet - The bet to evaluate against
 * @returns Promise<boolean> - True if all conditions are satisfied
 * 
 * @example
 * // Alert for fresh whale: account <= 48h AND bet >= $10,000
 * const matches = await evaluateAlert(freshWhaleAlert, largeBet);
 */
async function evaluateAlert(alert: AlertWithConditions, bet: Bet): Promise<boolean> {
  // Skip inactive alerts or those with no conditions
  if (!alert.isActive || alert.conditions.length === 0) {
    return false;
  }
  
  // Fetch market data only if needed for category conditions
  let market: { category?: string | null } | undefined;
  const needsCategory = alert.conditions.some(c => c.conditionType === "category");
  
  if (needsCategory) {
    // storage.getMarket: Fetches market by ID, returns Market | undefined
    market = await storage.getMarket(bet.marketId);
  }
  
  // Evaluate all conditions (AND logic - all must pass)
  for (const condition of alert.conditions) {
    if (!evaluateCondition(condition, bet, market)) {
      return false;
    }
  }
  
  return true;
}

/**
 * Main entry point for alert evaluation.
 * Evaluates all active alerts for a platform against a new bet.
 * Creates notifications for any matching alerts.
 * 
 * @param bet - The new bet to evaluate against all active alerts
 * @returns Promise<void>
 * 
 * @example
 * // Called when a new bet is received
 * await evaluateAlertsForBet(newBet);
 */
export async function evaluateAlertsForBet(bet: Bet): Promise<void> {
  try {
    // storage.getActiveAlertsForPlatform: Fetches active alerts for a platform
    // Input: Platform (polymarket/kalshi)
    // Output: Array of AlertWithConditions
    const activeAlerts = await storage.getActiveAlertsForPlatform(bet.platform as Platform);
    
    for (const alert of activeAlerts) {
      const matches = await evaluateAlert(alert, bet);
      
      if (matches) {
        // storage.createAlertNotification: Creates a notification record
        // Input: { id, alertId, betId }
        // Output: AlertNotification
        await storage.createAlertNotification({
          id: randomUUID(),
          alertId: alert.id,
          betId: bet.id
        });
        
        console.log(`Alert "${alert.name}" triggered for bet ${bet.id}`);
        
        // Send email notification if user has email alerts enabled
        try {
          const user = await storage.getUser(alert.userId);
          if (user && user.emailAlertsEnabled && user.email) {
            // Only Pro users can receive email notifications
            const isPro = user.subscriptionTier === "pro" || user.isGifted;
            if (isPro) {
              await sendAlertNotification(user, alert, bet);
            }
          }
        } catch (emailError) {
          console.error(`Error sending email for alert ${alert.id}:`, emailError);
        }
      }
    }
  } catch (error) {
    console.error("Error evaluating alerts for bet:", error);
  }
}
