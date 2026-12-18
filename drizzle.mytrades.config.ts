/**
 * Pushes only the Kalshi / Market Edge tables (kalshi_*, market_edge_*),
 * leaving every other table alone. Use this on a database whose older tables
 * have drifted from the code: `npm run db:push:kalshi`.
 */
import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

export default defineConfig({
  out: "./migrations",
  schema: ["./shared/models/kalshiTrades.ts", "./shared/models/kalshiPicks.ts", "./shared/models/marketEdge.ts"],
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL },
  tablesFilter: ["kalshi_*", "market_edge_*"],
});
