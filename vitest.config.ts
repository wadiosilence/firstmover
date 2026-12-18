// Plain object (no `vitest/config` import): vitest runs via `npx` because
// Replit's package firewall blocks one of its dependencies (tinypool).
import path from "path";

export default {
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "shared"),
      "@": path.resolve(__dirname, "client", "src"),
    },
  },
  test: {
    include: ["server/**/*.test.ts", "shared/**/*.test.ts"],
    environment: "node",
  },
};
