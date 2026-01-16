import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";

// Subscription tier type
export type SubscriptionTier = "free" | "pro";

// Session storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)]
);

// Subscription status type
export type SubscriptionStatus = "active" | "past_due" | "canceled" | "unpaid" | "trialing" | "incomplete" | "incomplete_expired" | "paused" | null;

// User storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  subscriptionTier: varchar("subscription_tier").$type<SubscriptionTier>().default("free"),
  subscriptionExpiresAt: timestamp("subscription_expires_at"),
  subscriptionStatus: varchar("subscription_status").$type<SubscriptionStatus>(),
  stripeCustomerId: varchar("stripe_customer_id"),
  stripeSubscriptionId: varchar("stripe_subscription_id"),
  referralCode: varchar("referral_code"),
  referredBy: varchar("referred_by"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Feature flags for subscription tiers
export interface FeatureAccess {
  csvExport: boolean;
  clusterVisualization: boolean;
  alertBacktesting: boolean;
  emailNotifications: boolean;
  apiAccess: boolean;
  maxAlerts: number;
}

export const FEATURE_ACCESS: Record<SubscriptionTier, FeatureAccess> = {
  free: {
    csvExport: false,
    clusterVisualization: false,
    alertBacktesting: false,
    emailNotifications: false,
    apiAccess: false,
    maxAlerts: 3,
  },
  pro: {
    csvExport: true,
    clusterVisualization: true,
    alertBacktesting: true,
    emailNotifications: true,
    apiAccess: true,
    maxAlerts: 50,
  },
};
