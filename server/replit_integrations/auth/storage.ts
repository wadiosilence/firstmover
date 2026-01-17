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

import { users, type User, type UpsertUser } from "@shared/models/auth";
import { db } from "../../db";
import { eq } from "drizzle-orm";

/**
 * Interface for auth storage operations.
 * IMPORTANT: These methods are mandatory for Replit Auth.
 */
export interface IAuthStorage {
  /**
   * Retrieves a user by their ID.
   * 
   * @param id - User ID (OIDC subject claim)
   * @returns Promise<User | undefined> - User record or undefined
   */
  getUser(id: string): Promise<User | undefined>;
  
  /**
   * Creates or updates a user from OIDC claims.
   * 
   * @param user - User data from OIDC claims
   * @returns Promise<User> - Created or updated user record
   */
  upsertUser(user: UpsertUser): Promise<User>;
}

/**
 * Auth storage implementation using Drizzle ORM.
 * Provides database operations for user management.
 */
class AuthStorage implements IAuthStorage {
  /**
   * Retrieves a user by their ID from the database.
   * 
   * @param id - User ID (OIDC subject claim)
   * @returns Promise<User | undefined> - User record or undefined if not found
   */
  async getUser(id: string): Promise<User | undefined> {
    // db.select: Queries users table with Drizzle ORM
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  /**
   * Creates a new user or updates existing user.
   * Uses PostgreSQL UPSERT (INSERT ... ON CONFLICT DO UPDATE).
   * 
   * On conflict (existing user):
   * - Updates all provided fields
   * - Sets updatedAt to current timestamp
   * 
   * @param userData - User data from OIDC claims
   * @returns Promise<User> - Created or updated user record
   */
  async upsertUser(userData: UpsertUser): Promise<User> {
    // db.insert: Inserts user with upsert on ID conflict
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
}

/**
 * Singleton auth storage instance.
 * Used by auth routes and Replit Auth integration.
 */
export const authStorage = new AuthStorage();
