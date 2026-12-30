import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Guardrail: integration tests mutate the REAL Supabase project in .env.local (creating test users and expiring old sessions).
// Require explicit opt-in so they are never run accidentally against a live production database.
if (process.env.ALLOW_INTEGRATION_TESTS !== "true") {
  throw new Error(
    "Refusing to run integration tests without ALLOW_INTEGRATION_TESTS=true. These tests mutate the database in .env.local — use a dedicated test database only.",
  );
}

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/integration/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 30_000, fileParallelism: false },
});
