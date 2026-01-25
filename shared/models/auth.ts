/**
 * @file shared/models/auth.ts
 * @description Authentication and user management schema for MarketPulse.
 * 
 * This module defines:
 * - User table schema with subscription and role fields
 * - Session table for Replit Auth integration
 * - Audit log table for tracking admin actions
 * - Feature access definitions for subscription tiers
 * 
 * IMPORTANT: The users and sessions tables are mandatory for Replit Auth.
 * Do not drop or rename these tables.
 */

import { sql } from "drizzle-orm";
import { index, jsonb, pgTable, timestamp, varchar, boolean, text } from "drizzle-orm/pg-core";

/**
 * Subscription tier type.
 * Currently supports free and pro tiers.
 */
export type SubscriptionTier = "free" | "pro";

/**
 * User role type.
 * Controls access to admin panel features.
 */
export type UserRole = "user" | "admin";

// ============================================
// SESSIONS TABLE (Required by Replit Auth)
// ============================================

/**
 * Session storage table.
 * IMPORTANT: This table is mandatory for Replit Auth - do not drop it.
 * Stores Express session data for authenticated users.
 */
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)]
);

// ============================================
// USERS TABLE (Required by Replit Auth)
// ============================================

/**
 * Subscription status values from Stripe.
 */
export type SubscriptionStatus = "active" | "past_due" | "canceled" | "unpaid" | "trialing" | "incomplete" | "incomplete_expired" | "paused" | null;

/**
 * User storage table.
 * IMPORTANT: This table is mandatory for Replit Auth - do not drop it.
 * 
 * Extends base Replit Auth user with:
 * - Role management (user/admin)
 * - Subscription tracking (Stripe integration)
 * - Gift subscription management
 * - Referral code system
 */
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  // Role and admin fields
  role: varchar("role").$type<UserRole>().default("user"),
  // Subscription fields (Stripe integration)
  subscriptionTier: varchar("subscription_tier").$type<SubscriptionTier>().default("free"),
  subscriptionExpiresAt: timestamp("subscription_expires_at"),
  subscriptionStatus: varchar("subscription_status").$type<SubscriptionStatus>(),
  stripeCustomerId: varchar("stripe_customer_id"),
  stripeSubscriptionId: varchar("stripe_subscription_id"),
  // Gift subscription fields (for beta testers)
  isGifted: boolean("is_gifted").default(false),
  giftedBy: varchar("gifted_by"),
  giftedAt: timestamp("gifted_at"),
  giftExpiresAt: timestamp("gift_expires_at"),
  giftNotes: text("gift_notes"),
  // Referral fields
  referralCode: varchar("referral_code"),
  referredBy: varchar("referred_by"),
  // Email notification preferences
  emailAlertsEnabled: boolean("email_alerts_enabled").default(false),
  weeklyDigestEnabled: boolean("weekly_digest_enabled").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

/**
 * Sanitized user type for public API responses.
 * Excludes sensitive fields like Stripe IDs, internal admin notes, and referral data.
 * 
 * Excluded fields:
 * - stripeCustomerId/stripeSubscriptionId: Internal payment identifiers
 * - giftedBy/giftNotes: Internal admin information
 * - referralCode: Could be exploited if exposed
 * - referredBy: User relationship data
 */
export type PublicUser = Omit<User, 
  | 'stripeCustomerId' 
  | 'stripeSubscriptionId' 
  | 'giftedBy' 
  | 'giftNotes'
  | 'referralCode'
  | 'referredBy'
>;

/**
 * Sanitizes a User object for public API responses.
 * Removes sensitive fields that shouldn't be exposed to clients.
 * 
 * @param user - Full user object from database
 * @returns Sanitized user object safe for client consumption
 */
export function sanitizeUserForClient(user: User): PublicUser {
  const { 
    stripeCustomerId, 
    stripeSubscriptionId, 
    giftedBy, 
    giftNotes,
    referralCode,
    referredBy,
    ...publicUser 
  } = user;
  return publicUser;
}

// ============================================
// AUDIT LOGS TABLE
// ============================================

/**
 * Audit log table for admin actions.
 * Tracks all administrative changes for security and accountability.
 * 
 * Common actions logged:
 * - gift_pro: Granting Pro subscription
 * - revoke_gift: Revoking gifted subscription
 * - change_role: Changing user role (admin/user)
 */
export const auditLogs = pgTable("audit_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  adminId: varchar("admin_id").notNull(),
  adminEmail: varchar("admin_email"),
  action: varchar("action").notNull(),
  targetUserId: varchar("target_user_id"),
  targetUserEmail: varchar("target_user_email"),
  details: text("details"), // JSON stringified additional info
  ipAddress: varchar("ip_address"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type AuditLog = typeof auditLogs.$inferSelect;
export type InsertAuditLog = typeof auditLogs.$inferInsert;

// ============================================
// BETA ALLOWLIST TABLE
// ============================================

/**
 * Allowlist status type.
 * Controls whether an invite is pending, accepted, or revoked.
 */
export type AllowlistStatus = "pending" | "accepted" | "revoked";

/**
 * Beta allowlist table for invite-only access.
 * Only users with an entry in this table can sign up/sign in.
 * 
 * Access flow:
 * 1. Admin adds email to allowlist with "pending" status
 * 2. User attempts login via Replit Auth
 * 3. Auth callback checks if email is in allowlist
 * 4. If found and not revoked, user can proceed
 * 5. Status updated to "accepted" on first successful login
 */
export const allowlist = pgTable("allowlist", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").notNull().unique(),
  status: varchar("status").$type<AllowlistStatus>().default("pending"),
  notes: text("notes"),
  invitedBy: varchar("invited_by"),
  invitedByEmail: varchar("invited_by_email"),
  acceptedAt: timestamp("accepted_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export type Allowlist = typeof allowlist.$inferSelect;
export type InsertAllowlist = typeof allowlist.$inferInsert;

// ============================================
// EMAIL LOGS TABLE
// ============================================

/**
 * Email log type - categorizes different email types.
 */
export type EmailType = "alert_notification" | "beta_welcome" | "performance_digest";

/**
 * Email log status - tracks delivery status.
 */
export type EmailStatus = "pending" | "sent" | "failed";

/**
 * Email logs table for tracking sent emails.
 * Used for debugging, analytics, and preventing duplicate sends.
 */
export const emailLogs = pgTable("email_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  userEmail: varchar("user_email").notNull(),
  emailType: varchar("email_type").$type<EmailType>().notNull(),
  subject: varchar("subject").notNull(),
  status: varchar("status").$type<EmailStatus>().default("pending"),
  resendId: varchar("resend_id"), // Resend message ID for tracking
  alertId: varchar("alert_id"), // If alert notification, which alert triggered it
  betId: varchar("bet_id"), // If alert notification, which bet matched
  errorMessage: text("error_message"), // Error details if failed
  sentAt: timestamp("sent_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type EmailLog = typeof emailLogs.$inferSelect;
export type InsertEmailLog = typeof emailLogs.$inferInsert;

// ============================================
// FEATURE ACCESS CONFIGURATION
// ============================================

/**
 * Feature access flags for subscription tiers.
 * Defines which features are available at each tier.
 */
export interface FeatureAccess {
  csvExport: boolean;
  clusterVisualization: boolean;
  alertBacktesting: boolean;
  emailNotifications: boolean;
  apiAccess: boolean;
  maxAlerts: number;
}

/**
 * Feature access configuration by subscription tier.
 * Used for soft-gating features in the UI with upgrade prompts.
 */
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
