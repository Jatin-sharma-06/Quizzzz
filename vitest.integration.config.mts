import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

// Integration tests talk to the REAL Supabase project from .env.local (service role) and clean up after themselves.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/integration/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 30_000, fileParallelism: false },
});
