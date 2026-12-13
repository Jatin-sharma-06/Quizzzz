import "server-only";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/server/db/supabase-server";
import { hashToken, identityKey, newToken, type ParticipantIdentity } from "@/server/auth/participant";
import { redis } from "@/server/redis/client";
import { publicChannel, publish } from "@/server/realtime/ably";
import { allow } from "@/server/redis/rate-limit";
import { findJoinableSession } from "./session-service";
import { normalizeName, type JoinInput } from "@/lib/validation/session";

type Result<T> = { ok: true; data: T } | { ok: false; error: string; rateLimited?: boolean };
const fail = (error: string, rateLimited = false): { ok: false; error: string; rateLimited?: boolean } => ({
  ok: false,
  error,
  ...(rateLimited ? { rateLimited: true } : {}),
});

/**
 * Join flow. Works both anonymously (userId omitted) and for signed-in users (userId links the seat to their history).
 * Rate limits: per-IP attempts (stops join-code guessing) and per-IP+code attempts.
 */
export async function joinSession(
  input: JoinInput,
  ip: string,
  userId?: string | null,
): Promise<Result<{ token: string; participantId: string; code: string }>> {
  if (!(await allow("join-ip", ip, 15, 60))) return fail("Too many attempts. Please wait a minute and try again.", true);
  if (!(await allow("join-code", `${ip}:${input.code}`, 6, 60))) return fail("Too many attempts. Please wait a minute and try again.", true);

  const session = await findJoinableSession(input.code);
  if (!session) return fail("We couldn't find an open quiz with that code. Check the code and try again.");

  const admin = createSupabaseAdminClient();
  const token = newToken();
  const baseArgs = {
    p_session_id: session.id,
    p_name: input.name,
    p_normalized: normalizeName(input.name),
    p_token_hash: hashToken(token),
    p_extra: {},
  };
  let { data: participantId, error } = await admin.rpc("join_session", userId ? { ...baseArgs, p_user_id: userId } : baseArgs);
  // Graceful fallback if migration 9 has not been applied yet.
  if (userId && error?.code === "PGRST202") {
    ({ data: participantId, error } = await admin.rpc("join_session", baseArgs));
  }
  if (error || !participantId) {
    const m = error?.message ?? "";
    if (m.includes("NAME_TAKEN")) return fail("That name is already taken in this quiz. Try another.");
    if (m.includes("SESSION_FULL")) return fail("This quiz is full.");
    if (m.includes("PARTICIPANT_REMOVED")) return fail("The host removed you from this quiz.");
    if (m.includes("ALREADY_LEFT")) return fail("You already left this quiz and cannot rejoin.");
    if (m.includes("SESSION_NOT_JOINABLE") || m.includes("SESSION_NOT_FOUND")) return fail("This quiz is no longer open to join.");
    console.error("[join] rpc failed", error);
    return fail("Could not join. Please try again.");
  }

  await publish(publicChannel(session.id), "participant_joined", { id: participantId, displayName: input.name });
  return { ok: true, data: { token, participantId, code: input.code } };
}

export type ParticipationHistoryRow = {
  participantId: string;
  sessionId: string;
  joinCode: string;
  quizTitle: string;
  sessionStatus: string;
  participantStatus: "active" | "left" | "removed";
  displayName: string;
  joinedAt: string;
  showResults: boolean;
  totalScore: number | null;
  correctAnswers: number | null;
  incorrectAnswers: number | null;
  unansweredQuestions: number | null;
  rank: number | null;
  totalPlayers: number | null;
};

/** Signed-in user's played quiz history. Returns [] if migration 9 is not yet applied. */
export async function listMyParticipations(): Promise<ParticipationHistoryRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("my_participations");
  if (error) {
    if (error.code !== "PGRST202") console.error("[history] rpc failed", error);
    return [];
  }
  return (data ?? []).map((r: Record<string, unknown>) => ({
    participantId: String(r.participant_id),
    sessionId: String(r.session_id),
    joinCode: String(r.join_code),
    quizTitle: String(r.quiz_title),
    sessionStatus: String(r.session_status),
    participantStatus: (r.participant_status as "active" | "left" | "removed") ?? "active",
    displayName: String(r.display_name),
    joinedAt: String(r.joined_at),
    showResults: Boolean(r.show_results),
    totalScore: r.total_score == null ? null : Number(r.total_score),
    correctAnswers: r.correct_answers == null ? null : Number(r.correct_answers),
    incorrectAnswers: r.incorrect_answers == null ? null : Number(r.incorrect_answers),
    unansweredQuestions: r.unanswered_questions == null ? null : Number(r.unanswered_questions),
    rank: r.rank == null ? null : Number(r.rank),
    totalPlayers: r.total_players == null ? null : Number(r.total_players),
  }));
}

/** Issues a fresh participant cookie for a signed-in user's active seat in an open session. */
export async function resumeMyParticipation(sessionId: string): Promise<Result<{ token: string; code: string }>> {
  const supabase = await createSupabaseServerClient();
  const token = newToken();
  const { data: code, error } = await supabase.rpc("resume_participation", {
    p_session_id: sessionId,
    p_token_hash: hashToken(token),
  });
  if (error || !code) return fail("This quiz session is no longer open.");
  return { ok: true, data: { token, code: String(code) } };
}

/**
 * A player leaves on their own. Identity comes from the verified cookie (never from client input), so nobody can remove
 * someone else. The cached identity is dropped immediately so the old cookie stops working at once.
 */
export async function leaveSession(me: ParticipantIdentity, tokenHash: string | null): Promise<void> {
  if (tokenHash) await redis().del(identityKey(tokenHash)).catch(() => {});
  if (me.status !== "active") return;
  const { data, error } = await createSupabaseAdminClient().rpc("leave_participant", { p_session_id: me.sessionId, p_participant_id: me.id });
  if (error) {
    console.error("[leave] rpc failed", error);
    return;
  }
  if (data) await publish(publicChannel(me.sessionId), "participant_left", { participantId: me.id });
}
