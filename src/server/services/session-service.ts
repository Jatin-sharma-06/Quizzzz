import "server-only";
import { randomInt } from "node:crypto";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/server/db/supabase-server";
import { getCurrentProfile } from "@/server/auth/session";
import { publicChannel, publish } from "@/server/realtime/ably";
import { redis } from "@/server/redis/client";
import { identityKey } from "@/server/auth/participant";
import { JOIN_CODE_ALPHABET, JOIN_CODE_LENGTH } from "@/lib/validation/session";
import { parseSettings } from "@/lib/validation/quiz";
import { SESSION_MAX_AGE_HOURS } from "@/lib/types/live";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export function generateJoinCode(): string {
  let code = "";
  for (let i = 0; i < JOIN_CODE_LENGTH; i++) code += JOIN_CODE_ALPHABET[randomInt(JOIN_CODE_ALPHABET.length)];
  return code;
}

/**
 * Creates a session in WAITING state (lobby open). Ownership is checked through the user-scoped client
 * (RLS only returns quizzes the caller owns); the insert itself is server-only, so it uses the service role.
 */
export async function createSession(userId: string, quizId: string): Promise<Result<{ id: string; joinCode: string }>> {
  const supabase = await createSupabaseServerClient();
  const { data: me } = await supabase.from("profiles").select("status").eq("id", userId).maybeSingle();
  if (me?.status !== "active") return fail("Your account is suspended.");
  const { data: quiz } = await supabase
    .from("quizzes")
    .select("id,status,settings,questions(count)")
    .eq("id", quizId)
    .maybeSingle();
  if (!quiz) return fail("Quiz not found.");
  if (quiz.status !== "published") return fail("Publish the quiz before hosting it.");
  const questionCount = (quiz.questions as unknown as { count: number }[])[0]?.count ?? 0;
  if (questionCount < 1) return fail("Add at least one question before hosting.");

  const admin = createSupabaseAdminClient();
  const settings = parseSettings(quiz.settings);
  for (let attempt = 0; attempt < 8; attempt++) {
    const joinCode = generateJoinCode();
    const { data, error } = await admin
      .from("quiz_sessions")
      .insert({ quiz_id: quizId, host_id: userId, join_code: joinCode, status: "WAITING", settings })
      .select("id,join_code")
      .single();
    if (!error) return { ok: true, data: { id: data.id, joinCode: data.join_code } };
    if (error.code !== "23505") break; // only a code collision is worth retrying
  }
  return fail("Could not start a session. Please try again.");
}

export type HostSessionView = {
  id: string;
  quizId: string;
  quizTitle: string;
  joinCode: string;
  status: string;
  createdAt: string;
  participantCount: number;
  maxParticipants: number;
  questionCount: number;
  participants: { id: string; displayName: string; joinedAt: string }[];
};

/** RLS: returns null unless the caller hosts this session (or is admin). */
export async function getHostSession(sessionId: string): Promise<HostSessionView | null> {
  const supabase = await createSupabaseServerClient();
  const { data: s } = await supabase
    .from("quiz_sessions")
    .select("id,quiz_id,join_code,status,created_at,participant_count,settings,quizzes(title,questions(count))")
    .eq("id", sessionId)
    .maybeSingle();
  if (!s) return null;
  const { data: people } = await supabase
    .from("participants")
    .select("id,display_name,joined_at")
    .eq("session_id", sessionId)
    .eq("status", "active")
    .order("joined_at", { ascending: true });
  const quiz = s.quizzes as unknown as { title: string; questions: { count: number }[] } | null;
  return {
    id: s.id,
    quizId: s.quiz_id,
    quizTitle: quiz?.title ?? "Quiz",
    joinCode: s.join_code,
    status: s.status,
    createdAt: s.created_at,
    participantCount: s.participant_count,
    maxParticipants: parseSettings(s.settings).maxParticipants,
    questionCount: quiz?.questions[0]?.count ?? 0,
    participants: (people ?? []).map((p) => ({ id: p.id, displayName: p.display_name, joinedAt: p.joined_at })),
  };
}

/** Current active players (RLS: host only). Used to resync the host lobby, since realtime events can be missed. */
export async function listParticipants(sessionId: string): Promise<{ id: string; displayName: string; joinedAt: string }[] | null> {
  if (!(await assertHost(sessionId))) return null;
  const { data } = await createSupabaseAdminClient()
    .from("participants")
    .select("id,display_name,joined_at")
    .eq("session_id", sessionId)
    .eq("status", "active")
    .order("joined_at", { ascending: true })
    .limit(2000);
  return (data ?? []).map((p) => ({ id: p.id, displayName: p.display_name, joinedAt: p.joined_at }));
}

/** Verifies host/admin ownership + active status in one session lookup (reuses cached profile). */
export async function getAuthorizedHostSession(sessionId: string): Promise<{ quizId: string; status: string } | null> {
  const profile = await getCurrentProfile();
  if (!profile || profile.status !== "active") return null;
  const { data } = await createSupabaseAdminClient()
    .from("quiz_sessions")
    .select("host_id,quiz_id,status")
    .eq("id", sessionId)
    .maybeSingle();
  if (!data) return null;
  if (data.host_id !== profile.id && profile.role !== "admin") return null;
  return { quizId: data.quiz_id, status: data.status };
}

/** Confirms the caller hosts the session (and is active) before any service-role write. */
export async function assertHost(sessionId: string): Promise<boolean> {
  return !!(await getAuthorizedHostSession(sessionId));
}

export async function cancelSession(sessionId: string): Promise<Result<null>> {
  if (!(await assertHost(sessionId))) return fail("Session not found.");
  const { data, error } = await createSupabaseAdminClient()
    .from("quiz_sessions")
    .update({ status: "CANCELLED", ended_at: new Date().toISOString() })
    .eq("id", sessionId)
    .in("status", ["CREATED", "WAITING"])
    .select("id");
  if (error) return fail("Could not cancel the session.");
  if (!data?.length) return fail("Only a session that has not started can be cancelled.");
  await publish(publicChannel(sessionId), "session_cancelled", {});
  return { ok: true, data: null };
}

export async function removeParticipant(sessionId: string, participantId: string): Promise<Result<null>> {
  if (!(await assertHost(sessionId))) return fail("Session not found.");
  const { error } = await createSupabaseAdminClient().rpc("remove_participant", {
    p_session_id: sessionId,
    p_participant_id: participantId,
  });
  if (error) return fail("Could not remove the participant.");
  // Drop the cached identity so the removed player is locked out immediately, not after the cache expires.
  const { data: p } = await createSupabaseAdminClient().from("participants").select("participant_token_hash").eq("id", participantId).maybeSingle();
  if (p) await redis().del(identityKey(p.participant_token_hash)).catch(() => {});
  await publish(publicChannel(sessionId), "participant_removed", { participantId });
  return { ok: true, data: null };
}

/** Public lookup by code for the join flow. Only joinable (WAITING) sessions are returned. */
export async function findJoinableSession(code: string): Promise<{ id: string } | null> {
  const { data } = await createSupabaseAdminClient()
    .from("quiz_sessions")
    .select("id")
    .eq("join_code", code)
    .eq("status", "WAITING")
    .gt("created_at", new Date(Date.now() - SESSION_MAX_AGE_HOURS * 3600_000).toISOString()) // a stale lobby is not joinable even before the hourly job ends it
    .maybeSingle();
  return data ?? null;
}
