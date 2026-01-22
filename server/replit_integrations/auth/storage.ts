/**
 * @file server/replit_integrations/auth/storage.ts
 * @description Auth storage layer for Replit Auth integration.
 * 
 * This module provides user storage operations required by Replit Auth:
 * - getUser: Retrieve user by ID
 * - upsertUser: Create or update user from OIDC claims
 * 
 * IMPORTANT: These operations are mandatory for Replit Auth.
 * Do not remove or modify the interface signature.
 * 
 * The storage uses Drizzle ORM with PostgreSQL for persistence.
 * User records are created on first login and updated on subsequent logins.
 */

import { users, allowlist, type User, type UpsertUser, type Allowlist, type InsertAllowlist } from "@shared/models/auth";
import { db } from "../../db";
import { eq, desc, and, ne } from "drizzle-orm";

/**
 * Interface for auth storage operations.
 * IMPORTANT: These methods are mandatory for Replit Auth.
 */
export interface IAuthStorage {
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
}

/**
 * Auth storage implementation using Drizzle ORM.
 * Provides database operations for user management and beta allowlist.
 */
class AuthStorage implements IAuthStorage {
  /**
   * Retrieves a user by their ID from the database.
   */
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  /**
   * Creates a new user or updates existing user.
   * Uses PostgreSQL UPSERT (INSERT ... ON CONFLICT DO UPDATE).
   */
  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  // ============================================
  // ALLOWLIST OPERATIONS
  // ============================================

  /**
   * Checks if an email is in the allowlist and not revoked.
   */
  async checkAllowlist(email: string): Promise<Allowlist | undefined> {
    const [entry] = await db
      .select()
      .from(allowlist)
      .where(and(eq(allowlist.email, email.toLowerCase()), ne(allowlist.status, "revoked")));
    return entry;
  }

  /**
   * Marks an allowlist entry as accepted on first login.
   */
  async markAllowlistAccepted(email: string): Promise<void> {
    await db
      .update(allowlist)
      .set({ status: "accepted", acceptedAt: new Date(), updatedAt: new Date() })
      .where(eq(allowlist.email, email.toLowerCase()));
  }

  /**
   * Gets all allowlist entries for admin panel.
   */
  async getAllowlist(): Promise<Allowlist[]> {
    return db.select().from(allowlist).orderBy(desc(allowlist.createdAt));
  }

  /**
   * Adds an email to the allowlist.
   */
  async addToAllowlist(data: InsertAllowlist): Promise<Allowlist> {
    const [entry] = await db
      .insert(allowlist)
      .values({ ...data, email: data.email.toLowerCase() })
      .returning();
    return entry;
  }

  /**
   * Updates an allowlist entry status.
   */
  async updateAllowlistStatus(id: string, status: "pending" | "accepted" | "revoked"): Promise<void> {
    await db
      .update(allowlist)
      .set({ status, updatedAt: new Date() })
      .where(eq(allowlist.id, id));
  }

  /**
   * Removes an entry from the allowlist.
   */
  async removeFromAllowlist(id: string): Promise<void> {
    await db.delete(allowlist).where(eq(allowlist.id, id));
  }
}

/**
 * Singleton auth storage instance.
 * Used by auth routes and Replit Auth integration.
 */
export const authStorage = new AuthStorage();
