import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, timestamp, varchar, boolean, text } from "drizzle-orm/pg-core";

// Subscription tier type
export type SubscriptionTier = "free" | "pro";

// User role type
export type UserRole = "user" | "admin";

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
  // Role and admin fields
  role: varchar("role").$type<UserRole>().default("user"),
  // Subscription fields
  subscriptionTier: varchar("subscription_tier").$type<SubscriptionTier>().default("free"),
  subscriptionExpiresAt: timestamp("subscription_expires_at"),
  subscriptionStatus: varchar("subscription_status").$type<SubscriptionStatus>(),
  stripeCustomerId: varchar("stripe_customer_id"),
  stripeSubscriptionId: varchar("stripe_subscription_id"),
  // Gift subscription fields
  isGifted: boolean("is_gifted").default(false),
  giftedBy: varchar("gifted_by"),
  giftedAt: timestamp("gifted_at"),
  giftExpiresAt: timestamp("gift_expires_at"),
  giftNotes: text("gift_notes"),
  // Referral fields
  referralCode: varchar("referral_code"),
  referredBy: varchar("referred_by"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Audit log table for admin actions
export const auditLogs = pgTable("audit_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  adminId: varchar("admin_id").notNull(),
  adminEmail: varchar("admin_email"),
  action: varchar("action").notNull(), // e.g., "gift_pro", "revoke_gift", "change_role"
  targetUserId: varchar("target_user_id"),
  targetUserEmail: varchar("target_user_email"),
  details: text("details"), // JSON stringified additional info
  ipAddress: varchar("ip_address"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = typeof auditLogs.$inferInsert;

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
