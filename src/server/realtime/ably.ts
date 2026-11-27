import "server-only";
import { createHttpClient } from "@ably/pubsub-server";
import { serverEnv } from "@/server/env";

/**
 * Realtime layer. Everything else imports from here, so the transport can be swapped later.
 * Uses the v3 server SDK: Ably accounts on MAU pricing reject the old `ably` v2 package.
 */

export const publicChannel = (sessionId: string) => `quiz:${sessionId}:public`;
export const hostChannel = (sessionId: string) => `quiz:${sessionId}:host`;

let http: ReturnType<typeof createHttpClient> | undefined;
function client() {
  return (http ??= createHttpClient({ key: serverEnv().ABLY_API_KEY }));
}

/** Server-only publish. Clients can never publish on these channels (see token capabilities). */
export async function publish(channel: string, event: string, data: unknown): Promise<void> {
  try {
    await client().channels.get(channel).publish(event, data);
  } catch (err) {
    // Realtime is best-effort fan-out; the database stays the source of truth.
    console.error("[ably] publish failed", event, err);
  }
}

export type Role = "host" | "participant";

/** Scoped, short-lived token request. Participants: subscribe + presence only. Host: subscribe on both. */
export async function createTokenRequest(role: Role, sessionId: string, clientId: string) {
  const capability: Record<string, string[]> =
    role === "host"
      ? { [publicChannel(sessionId)]: ["subscribe", "presence"], [hostChannel(sessionId)]: ["subscribe"] }
      : { [publicChannel(sessionId)]: ["subscribe", "presence"] };
  return client().auth.createTokenRequest({ clientId, capability: JSON.stringify(capability), ttl: 60 * 60 * 1000 });
}
