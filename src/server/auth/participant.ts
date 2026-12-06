import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { redis } from "@/server/redis/client";

export const PARTICIPANT_COOKIE = "qz_p";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");

export async function setParticipantCookie(token: string) {
  (await cookies()).set(PARTICIPANT_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24, // a quiz session never lasts a day
  });
}

/** Removes the participant cookie and returns the hash of the token it held (to drop the identity cache), or null. */
export async function clearParticipantCookie(): Promise<string | null> {
  const store = await cookies();
  const token = store.get(PARTICIPANT_COOKIE)?.value;
  store.delete(PARTICIPANT_COOKIE);
  return token ? hashToken(token) : null;
}

export type ParticipantIdentity = {
  id: string;
  sessionId: string;
  displayName: string;
  status: "active" | "left" | "removed";
};

/** Short-lived identity cache so the hot endpoints (answer, sync, standing) skip a database round trip. Removal deletes it. */
const IDENTITY_TTL_SECONDS = 120;
export const identityKey = (tokenHash: string) => `p:${tokenHash}`;

/** Resolves the anonymous participant from the httpOnly cookie, or null. */
export async function getParticipant(): Promise<ParticipantIdentity | null> {
  const token = (await cookies()).get(PARTICIPANT_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const hash = hashToken(token);
  try {
    const cached = await redis().get<ParticipantIdentity | string>(identityKey(hash));
    if (cached) return typeof cached === "string" ? (JSON.parse(cached) as ParticipantIdentity) : cached;
  } catch {
    /* cache is an optimisation: fall through to the database */
  }
  const { data } = await createSupabaseAdminClient()
    .from("participants")
    .select("id,session_id,display_name,status")
    .eq("participant_token_hash", hashToken(token))
    .maybeSingle();
  if (!data) return null;
  const identity: ParticipantIdentity = { id: data.id, sessionId: data.session_id, displayName: data.display_name, status: data.status };
  if (identity.status === "active") redis().set(identityKey(hash), JSON.stringify(identity), { ex: IDENTITY_TTL_SECONDS }).catch(() => {});
  return identity;
}
