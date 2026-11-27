import "server-only";
import { Client, Receiver } from "@upstash/qstash";
import { serverEnv } from "@/server/env";
import { publicEnv } from "@/lib/env";
import { ANSWER_GRACE_MS } from "@/lib/types/live";

const isLocal = (url: string) => /^(https?:\/\/)?(localhost|127\.|0\.0\.0\.0|\[::1\])/i.test(url);

/**
 * Schedules the server-side "close this question" call for when its deadline passes.
 * QStash cannot reach localhost, so in local dev this is skipped and the host browser / player
 * "close-if-expired" fallbacks do the closing. Failures never block gameplay for the same reason.
 */
export async function scheduleQuestionClose(sessionId: string, questionId: string, deadline: number): Promise<void> {
  const appUrl = publicEnv.NEXT_PUBLIC_APP_URL;
  if (isLocal(appUrl)) return;
  try {
    const env = serverEnv();
    const client = new Client({ token: env.QSTASH_TOKEN, ...(env.QSTASH_URL ? { baseUrl: env.QSTASH_URL } : {}) });
    const delay = Math.max(1, Math.ceil((deadline + ANSWER_GRACE_MS + 300 - Date.now()) / 1000));
    await client.publishJSON({ url: `${appUrl}/api/internal/close-question`, body: { sessionId, questionId }, delay, retries: 3 });
  } catch (err) {
    console.error("[qstash] schedule failed (fallback closers will cover it)", err);
  }
}

/** Verifies that a request really came from QStash (signature over the raw body). */
export async function verifyQStash(signature: string | null, body: string): Promise<boolean> {
  if (!signature) return false;
  const env = serverEnv();
  try {
    return await new Receiver({ currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY, nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY }).verify({ signature, body });
  } catch {
    return false;
  }
}
