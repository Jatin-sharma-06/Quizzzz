import { defineConfig } from "vitest/config";
import path from "node:path";

// Integration tests talk to the REAL Supabase project from .env.local (service role) and clean up after themselves.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { include: ["tests/integration/**/*.test.ts"], testTimeout: 30_000, hookTimeout: 30_000, fileParallelism: false },
});
