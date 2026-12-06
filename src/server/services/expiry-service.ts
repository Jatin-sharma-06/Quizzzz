import "server-only";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { publicChannel, publish } from "@/server/realtime/ably";
import { redis } from "@/server/redis/client";
import { keys } from "@/server/redis/keys";
import { SESSION_MAX_AGE_HOURS } from "@/lib/types/live";

export type ExpiredSession = { id: string; status: "CANCELLED" | "COMPLETED" };

/**
 * Ends sessions that have been open longer than SESSION_MAX_AGE_HOURS. The state change and final ranking happen in ONE
 * database transaction (expire_stale_sessions); this wrapper then does the best-effort side effects: drop the secret
 * answer key from Redis and tell connected players. Pass `sessionId` to check a single session (used on access).
 * Never throws: a failure here must not break the page or job that called it.
 */
export async function expireStaleSessions(opts: { sessionId?: string; hours?: number } = {}): Promise<ExpiredSession[]> {
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("expire_stale_sessions", {
      p_hours: opts.hours ?? SESSION_MAX_AGE_HOURS,
      p_session_id: opts.sessionId ?? null,
    });
    if (error) {
      console.error("[expiry] rpc failed", error);
      return [];
    }
    const rows = (data ?? []) as { expired_id: string; expired_status: "CANCELLED" | "COMPLETED" }[];
    await Promise.all(
      rows.map(async (r) => {
        await redis().del(keys.current(r.expired_id)).catch(() => {});
        await publish(publicChannel(r.expired_id), r.expired_status === "COMPLETED" ? "session_ended" : "session_cancelled", {});
      }),
    );
    return rows.map((r) => ({ id: r.expired_id, status: r.expired_status }));
  } catch (err) {
    console.error("[expiry] failed", err);
    return [];
  }
}
