/**
 * @file server/db.ts
 * @description Database connection configuration for PostgreSQL.
 * 
 * This module initializes a connection pool to the PostgreSQL database
 * using the DATABASE_URL environment variable. It exports a Drizzle ORM
 * instance configured with the connection pool for type-safe database
 * operations throughout the application.
 * 
 * @requires DATABASE_URL - Environment variable containing the PostgreSQL connection string
 * @exports db - Drizzle ORM instance for database operations
 */

import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

const { Pool } = pg;

// Validate required environment variable
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set");
}

/**
 * PostgreSQL connection pool.
 * Manages a pool of database connections for efficient query execution.
 */
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

/**
 * Drizzle ORM database instance.
 * Provides type-safe database operations using the connection pool.
 * 
 * @example
 * import { db } from "./db";
 * import { users } from "@shared/models/auth";
 * 
 * const allUsers = await db.select().from(users);
 */
export const db = drizzle(pool);
