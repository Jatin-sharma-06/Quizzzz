import "server-only";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { hashToken, newToken } from "@/server/auth/participant";
import { publicChannel, publish } from "@/server/realtime/ably";
import { allow } from "@/server/redis/rate-limit";
import { findJoinableSession } from "./session-service";
import { normalizeName, type JoinInput } from "@/lib/validation/session";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/**
 * Join flow. Rate limits: per-IP attempts (stops join-code guessing) and per-IP+code attempts.
 * The generic "check the code" message never reveals whether a code exists.
 */
export async function joinSession(
  input: JoinInput,
  ip: string,
): Promise<Result<{ token: string; participantId: string; code: string }>> {
  if (!(await allow("join-ip", ip, 15, 60))) return fail("Too many attempts. Please wait a minute and try again.");
  if (!(await allow("join-code", `${ip}:${input.code}`, 6, 60))) return fail("Too many attempts. Please wait a minute and try again.");

  const session = await findJoinableSession(input.code);
  if (!session) return fail("We couldn't find an open quiz with that code. Check the code and try again.");

  const token = newToken();
  const { data: participantId, error } = await createSupabaseAdminClient().rpc("join_session", {
    p_session_id: session.id,
    p_name: input.name,
    p_normalized: normalizeName(input.name),
    p_token_hash: hashToken(token),
    p_extra: {},
  });
  if (error || !participantId) {
    const m = error?.message ?? "";
    if (m.includes("NAME_TAKEN")) return fail("That name is already taken in this quiz. Try another.");
    if (m.includes("SESSION_FULL")) return fail("This quiz is full.");
    if (m.includes("SESSION_NOT_JOINABLE") || m.includes("SESSION_NOT_FOUND")) return fail("This quiz is no longer open to join.");
    console.error("[join] rpc failed", error);
    return fail("Could not join. Please try again.");
  }

  await publish(publicChannel(session.id), "participant_joined", { id: participantId, displayName: input.name });
  return { ok: true, data: { token, participantId, code: input.code } };
}
