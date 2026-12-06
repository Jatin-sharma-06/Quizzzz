import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { redis } from "./client";

const limiters = new Map<string, Ratelimit>();

function limiter(name: string, max: number, windowSeconds: number): Ratelimit {
  let l = limiters.get(name);
  if (!l) {
    l = new Ratelimit({
      redis: redis(),
      limiter: Ratelimit.slidingWindow(max, `${windowSeconds} s`),
      prefix: `rl:${name}`,
    });
    limiters.set(name, l);
  }
  return l;
}

/**
 * Returns true if the call is allowed. FAILS CLOSED: if Redis is unreachable we refuse rather than
 * leave join-code brute forcing unprotected.
 */
export async function allow(name: string, key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    const res = await limiter(name, max, windowSeconds).limit(key);
    return res.success;
  } catch (err) {
    console.error("[rate-limit] Redis error, failing closed", err);
    return false;
  }
}

/**
 * Same as allow() but FAILS OPEN: for gameplay endpoints, where a Redis blip must not lock every player out.
 * It still stops a single client from hammering expensive endpoints while Redis is healthy.
 */
export async function allowOpen(name: string, key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    return (await limiter(name, max, windowSeconds).limit(key)).success;
  } catch {
    return true;
  }
}
