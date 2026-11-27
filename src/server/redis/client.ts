import "server-only";
import { Redis } from "@upstash/redis";
import { serverEnv } from "@/server/env";

let client: Redis | undefined;

/** Shared Upstash Redis (REST) client. Business logic depends on this module, not on the vendor. */
export function redis(): Redis {
  if (!client) {
    const env = serverEnv();
    client = new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN });
  }
  return client;
}
