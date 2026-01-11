import { storage } from "./storage";
import type { Bet, AlertWithConditions, AlertCondition, Platform } from "@shared/schema";
import { randomUUID } from "crypto";

function evaluateCondition(condition: AlertCondition, bet: Bet, market?: { category?: string | null }): boolean {
  const { conditionType, comparator, value } = condition;
  
  switch (conditionType) {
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
    
    case "accountAgeHours": {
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
    
    case "marketId": {
      if (comparator === "equals") {
        return bet.marketId === value;
      }
      return false;
    }
    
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

async function evaluateAlert(alert: AlertWithConditions, bet: Bet): Promise<boolean> {
  if (!alert.isActive || alert.conditions.length === 0) {
    return false;
  }
  
  let market: { category?: string | null } | undefined;
  const needsCategory = alert.conditions.some(c => c.conditionType === "category");
  
  if (needsCategory) {
    market = await storage.getMarket(bet.marketId);
  }
  
  for (const condition of alert.conditions) {
    if (!evaluateCondition(condition, bet, market)) {
      return false;
    }
  }
  
  return true;
}

export async function evaluateAlertsForBet(bet: Bet): Promise<void> {
  try {
    const activeAlerts = await storage.getActiveAlertsForPlatform(bet.platform as Platform);
    
    for (const alert of activeAlerts) {
      const matches = await evaluateAlert(alert, bet);
      
      if (matches) {
        await storage.createAlertNotification({
          id: randomUUID(),
          alertId: alert.id,
          betId: bet.id
        });
        
        console.log(`Alert "${alert.name}" triggered for bet ${bet.id}`);
      }
    }
  } catch (error) {
    console.error("Error evaluating alerts for bet:", error);
  }
}
