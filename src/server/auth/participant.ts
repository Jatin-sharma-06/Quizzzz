import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";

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

export type ParticipantIdentity = {
  id: string;
  sessionId: string;
  displayName: string;
  status: "active" | "left" | "removed";
};

/** Resolves the anonymous participant from the httpOnly cookie, or null. */
export async function getParticipant(): Promise<ParticipantIdentity | null> {
  const token = (await cookies()).get(PARTICIPANT_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const { data } = await createSupabaseAdminClient()
    .from("participants")
    .select("id,session_id,display_name,status")
    .eq("participant_token_hash", hashToken(token))
    .maybeSingle();
  if (!data) return null;
  return { id: data.id, sessionId: data.session_id, displayName: data.display_name, status: data.status };
}
