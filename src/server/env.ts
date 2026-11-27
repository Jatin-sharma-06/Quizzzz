import "server-only";
import { z } from "zod";

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  UPSTASH_REDIS_REST_URL: z.string().url(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1),
  // Set for the US region (https://qstash-us-east-1.upstash.io); leave unset for EU.
  QSTASH_URL: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional()),
  QSTASH_TOKEN: z.string().min(1),
  QSTASH_CURRENT_SIGNING_KEY: z.string().min(1),
  QSTASH_NEXT_SIGNING_KEY: z.string().min(1),
  ABLY_API_KEY: z.string().min(1),
});

let cached: z.infer<typeof serverSchema> | undefined;
/** Server-only secrets, validated lazily so the app can boot before all integrations are configured. */
export function serverEnv() {
  return (cached ??= serverSchema.parse(process.env));
}
