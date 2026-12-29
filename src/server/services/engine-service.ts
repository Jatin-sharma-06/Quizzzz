import "server-only";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { publicChannel, publish } from "@/server/realtime/ably";
import { redis } from "@/server/redis/client";
import { keys } from "@/server/redis/keys";
import { scheduleQuestionClose } from "@/server/jobs/qstash";
import { assertHost, getAuthorizedHostSession } from "./session-service";
import { getBoard } from "./standings-service";
import { ANSWER_GRACE_MS, type LiveState, type PublicQuestion, type QuestionPhase, type Reveal } from "@/lib/types/live";
import { parseSettings } from "@/lib/validation/quiz";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/**
 * Time model: a question is OPEN until `deadline`, still ACCEPTS answers until deadline + GRACE (network latency),
 * and is CLOSED from deadline + GRACE on. "Closed" is derived from time, never stored, so it survives restarts.
 * Closing early just moves the deadline back; pausing freezes the remaining time.
 */
const isClosedAt = (deadline: number, t: number) => t >= deadline + ANSWER_GRACE_MS;

/** Server-side record of the running question. Contains the secret answer key; lives in Redis only. */
export type CurrentQuestion = {
  questionId: string;
  index: number;
  correctOptionId: string;
  optionIds: string[];
  points: number;
  timeLimitSeconds: number;
  explanation: string | null;
  startedAt: number;
  deadline: number;
  paused: boolean;
  pausedAt: number | null;
};

const CURRENT_TTL_SECONDS = 60 * 60 * 6;

type QuestionRow = {
  id: string;
  question_text: string;
  points: number;
  time_limit_seconds: number;
  explanation: string | null;
  question_options: { id: string; option_text: string; option_order: number }[];
  question_answer_keys: { correct_option_id: string } | { correct_option_id: string }[] | null;
};

async function loadQuestions(quizId: string): Promise<QuestionRow[]> {
  const cacheKey = keys.questions(quizId);
  try {
    const cached = await redis().get<QuestionRow[] | string>(cacheKey);
    if (cached) return typeof cached === "string" ? (JSON.parse(cached) as QuestionRow[]) : cached;
  } catch {
    /* fall through to Postgres */
  }
  const { data, error } = await createSupabaseAdminClient()
    .from("questions")
    .select("id,question_text,points,time_limit_seconds,explanation,question_options(id,option_text,option_order),question_answer_keys(correct_option_id)")
    .eq("quiz_id", quizId)
    .eq("is_active", true)
    .order("question_order", { ascending: true });
  if (error) throw new Error("Failed to load questions");
  const rows = (data ?? []) as unknown as QuestionRow[];
  if (rows.length > 0) redis().set(cacheKey, JSON.stringify(rows), { ex: CURRENT_TTL_SECONDS }).catch(() => {});
  return rows;
}

async function isEndOnly(sessionId: string): Promise<boolean> {
  const cfgKey = keys.settings(sessionId);
  try {
    const cached = await redis().get<{ endOnly: boolean } | string>(cfgKey);
    if (cached) return (typeof cached === "string" ? (JSON.parse(cached) as { endOnly: boolean }) : cached).endOnly;
  } catch {
    /* fall through to Postgres */
  }
  const { data: sess } = await createSupabaseAdminClient().from("quiz_sessions").select("settings").eq("id", sessionId).maybeSingle();
  const endOnly = parseSettings(sess?.settings).leaderboard === "end_only";
  redis().set(cfgKey, JSON.stringify({ endOnly }), { ex: CURRENT_TTL_SECONDS }).catch(() => {});
  return endOnly;
}

const correctOf = (q: QuestionRow) => (Array.isArray(q.question_answer_keys) ? q.question_answer_keys[0] : q.question_answer_keys)?.correct_option_id;

function toPublic(q: QuestionRow, index: number, total: number): PublicQuestion {
  return {
    id: q.id,
    text: q.question_text,
    options: [...q.question_options].sort((a, b) => a.option_order - b.option_order).map((o) => ({ id: o.id, text: o.option_text })),
    points: q.points,
    timeLimitSeconds: q.time_limit_seconds,
    index,
    total,
  };
}

async function saveCurrent(sessionId: string, cur: CurrentQuestion) {
  await redis().set(keys.current(sessionId), JSON.stringify(cur), { ex: CURRENT_TTL_SECONDS });
}

function toCurrent(q: QuestionRow, index: number, startedAt: number, deadline: number, paused = false, pausedAt: number | null = null): CurrentQuestion {
  return {
    questionId: q.id,
    index,
    correctOptionId: correctOf(q) as string,
    optionIds: q.question_options.map((o) => o.id),
    points: q.points,
    timeLimitSeconds: q.time_limit_seconds,
    explanation: q.explanation ?? null,
    startedAt,
    deadline,
    paused,
    pausedAt,
  };
}

/** Current question for a session, from Redis; rebuilt from Postgres if Redis lost it. */
export async function loadCurrent(sessionId: string): Promise<CurrentQuestion | null> {
  const cached = await redis().get<CurrentQuestion | string>(keys.current(sessionId));
  if (cached) return typeof cached === "string" ? (JSON.parse(cached) as CurrentQuestion) : cached;

  const { data: s } = await createSupabaseAdminClient()
    .from("quiz_sessions")
    .select("quiz_id,status,paused_at,current_question_index,current_question_started_at,current_question_deadline")
    .eq("id", sessionId)
    .maybeSingle();
  if (!s || (s.status !== "LIVE" && s.status !== "PAUSED")) return null;
  if (s.current_question_index == null || !s.current_question_started_at || !s.current_question_deadline) return null;
  const q = (await loadQuestions(s.quiz_id))[s.current_question_index];
  if (!q || !correctOf(q)) return null;
  const paused = s.status === "PAUSED";
  const cur = toCurrent(q, s.current_question_index, Date.parse(s.current_question_started_at), Date.parse(s.current_question_deadline), paused, paused && s.paused_at ? Date.parse(s.paused_at) : null);
  await saveCurrent(sessionId, cur);
  return cur;
}

/** Answers per option for the question (cached once closed). Only ever called for a CLOSED question. */
async function computeReveal(sessionId: string, cur: CurrentQuestion): Promise<Reveal> {
  const admin = createSupabaseAdminClient();
  const countsKey = keys.revealCounts(sessionId, cur.questionId);
  let counts = await redis().get<Record<string, number> | string>(countsKey);
  if (typeof counts === "string") counts = JSON.parse(counts) as Record<string, number>;
  if (!counts) {
    const { data, error } = await admin
      .from("participant_answers")
      .select("selected_option_id")
      .eq("session_id", sessionId)
      .eq("question_id", cur.questionId);
    if (error) {
      console.error("[engine] computeReveal participant_answers query failed", { sessionId, questionId: cur.questionId, error });
      throw new Error("Failed to load answer counts");
    }
    const fresh: Record<string, number> = Object.fromEntries(cur.optionIds.map((id) => [id, 0]));
    for (const row of data ?? []) fresh[row.selected_option_id] = (fresh[row.selected_option_id] ?? 0) + 1;
    counts = fresh;
    await redis().set(countsKey, JSON.stringify(fresh), { ex: CURRENT_TTL_SECONDS });
  }
  const endOnly = await isEndOnly(sessionId);
  const board = endOnly ? { top: [], players: 0 } : await getBoard(sessionId, cur.questionId); // snapshot, cached per question
  return {
    questionId: cur.questionId,
    correctOptionId: cur.correctOptionId,
    counts,
    points: cur.points,
    explanation: cur.explanation ?? null,
    leaders: board.top,
    players: board.players,
  };
}

/** Reveals the result exactly once per question (SET NX) and broadcasts it. Safe to call from any closer. */
async function finalizeClose(sessionId: string, cur: CurrentQuestion): Promise<Reveal> {
  const first = await redis().set(keys.closed(sessionId, cur.questionId), 1, { nx: true, ex: CURRENT_TTL_SECONDS });
  if (!first) {
    // Another closer already won the lock; briefly wait for it to populate the Redis cache so 100 concurrent syncs don't stampede Postgres.
    const countsKey = keys.revealCounts(sessionId, cur.questionId);
    for (let i = 0; i < 4; i++) {
      if (await redis().exists(countsKey)) break;
      await new Promise((r) => setTimeout(r, 120));
    }
  }
  const reveal = await computeReveal(sessionId, cur);
  if (first) await publish(publicChannel(sessionId), "question_closed", { reveal });
  return reveal;
}

/** Starts question `index`: persists it, stores the secret key in Redis, schedules the close job, broadcasts. */
export async function startQuestionAt(sessionId: string, quizId: string, index: number): Promise<Result<QuestionPhase>> {
  const questions = await loadQuestions(quizId);
  const q = questions[index];
  if (!q) return fail("No such question.");
  if (!correctOf(q)) return fail(`Question ${index + 1} has no correct answer set.`);

  const startedAt = Date.now();
  const deadline = startedAt + q.time_limit_seconds * 1000;
  const { error } = await createSupabaseAdminClient()
    .from("quiz_sessions")
    .update({
      current_question_id: q.id,
      current_question_index: index,
      current_question_started_at: new Date(startedAt).toISOString(),
      current_question_deadline: new Date(deadline).toISOString(),
    })
    .eq("id", sessionId);
  if (error) return fail("Could not start the question.");

  await saveCurrent(sessionId, toCurrent(q, index, startedAt, deadline));

  const phase: QuestionPhase = { question: toPublic(q, index, questions.length), startedAt, deadline, serverNow: Date.now(), pausedRemainingMs: null, reveal: null };
  await Promise.all([scheduleQuestionClose(sessionId, q.id, deadline), publish(publicChannel(sessionId), "question_started", phase)]);
  return { ok: true, data: phase };
}

const hostSession = getAuthorizedHostSession;

/** Host action: WAITING -> LIVE and the first question. */
export async function startSession(sessionId: string): Promise<Result<QuestionPhase>> {
  if (!(await assertHost(sessionId))) return fail("Session not found.");
  const admin = createSupabaseAdminClient();
  const { data: s } = await admin.from("quiz_sessions").select("quiz_id,status,participant_count").eq("id", sessionId).maybeSingle();
  if (!s) return fail("Session not found.");
  if (s.status !== "WAITING") return fail("This session has already started.");
  if (s.participant_count < 1) return fail("Wait for at least one player to join.");

  const questions = await loadQuestions(s.quiz_id);
  if (questions.length < 1) return fail("This quiz has no questions.");
  const bad = questions.findIndex((q) => !correctOf(q));
  if (bad >= 0) return fail(`Question ${bad + 1} has no correct answer set.`);

  // Conditional update = the lock: only one concurrent "start" can win.
  const { data: won } = await admin
    .from("quiz_sessions")
    .update({ status: "LIVE", started_at: new Date().toISOString() })
    .eq("id", sessionId)
    .eq("status", "WAITING")
    .select("id");
  if (!won?.length) return fail("This session has already started.");

  const res = await startQuestionAt(sessionId, s.quiz_id, 0);
  if (!res.ok) await admin.from("quiz_sessions").update({ status: "WAITING", started_at: null }).eq("id", sessionId);
  return res;
}

/**
 * System/idempotent: if the running question's deadline (+grace) has passed, reveal it. Called by QStash, by the host's
 * browser, and by players' browsers as a fallback, so a late or missing job can never leave a question open forever.
 */
export async function closeIfExpired(sessionId: string): Promise<Reveal | null> {
  const cur = await loadCurrent(sessionId);
  if (!cur || cur.paused || !isClosedAt(cur.deadline, Date.now())) return null;
  return finalizeClose(sessionId, cur);
}

export async function hostCloseIfExpired(sessionId: string): Promise<Result<Reveal | null>> {
  if (!(await assertHost(sessionId))) return fail("Session not found.");
  return { ok: true, data: await closeIfExpired(sessionId) };
}

/** Host: end the question now (moves the deadline back so no more answers are accepted) and reveal. */
export async function closeNow(sessionId: string): Promise<Result<Reveal>> {
  const s = await hostSession(sessionId);
  if (!s) return fail("Session not found.");
  if (s.status !== "LIVE") return fail(s.status === "PAUSED" ? "Resume the quiz first." : "The quiz is not running.");
  const cur = await loadCurrent(sessionId);
  if (!cur) return fail("No question is running.");

  const now = Date.now();
  if (!isClosedAt(cur.deadline, now)) {
    cur.deadline = Math.min(cur.deadline, now - ANSWER_GRACE_MS); // closed immediately; no grace window for early closes
    await saveCurrent(sessionId, cur);
    await createSupabaseAdminClient().from("quiz_sessions").update({ current_question_deadline: new Date(cur.deadline).toISOString() }).eq("id", sessionId);
  }
  return { ok: true, data: await finalizeClose(sessionId, cur) };
}

export async function pauseSession(sessionId: string): Promise<Result<{ remainingMs: number }>> {
  const s = await hostSession(sessionId);
  if (!s) return fail("Session not found.");
  if (s.status !== "LIVE") return fail("The quiz is not running.");
  const cur = await loadCurrent(sessionId);
  if (!cur) return fail("No question is running.");

  const now = Date.now();
  const { data: won } = await createSupabaseAdminClient()
    .from("quiz_sessions")
    .update({ status: "PAUSED", paused_at: new Date(now).toISOString() })
    .eq("id", sessionId)
    .eq("status", "LIVE")
    .select("id");
  if (!won?.length) return fail("The quiz is not running.");

  cur.paused = true;
  cur.pausedAt = now;
  await saveCurrent(sessionId, cur);
  const remainingMs = Math.max(0, cur.deadline - now);
  await publish(publicChannel(sessionId), "session_paused", { remainingMs });
  return { ok: true, data: { remainingMs } };
}

export async function resumeSession(sessionId: string): Promise<Result<QuestionPhase>> {
  const s = await hostSession(sessionId);
  if (!s) return fail("Session not found.");
  if (s.status !== "PAUSED") return fail("The quiz is not paused.");
  const cur = await loadCurrent(sessionId);
  if (!cur || cur.pausedAt == null) return fail("No question is running.");

  const now = Date.now();
  const wasClosed = isClosedAt(cur.deadline, cur.pausedAt);
  if (!wasClosed) {
    cur.deadline = now + Math.max(0, cur.deadline - cur.pausedAt); // the clock resumes where it froze
    cur.startedAt += now - cur.pausedAt; // paused time must not count against anyone's response time
  }
  cur.paused = false;
  cur.pausedAt = null;

  const { data: won } = await createSupabaseAdminClient()
    .from("quiz_sessions")
    .update({ status: "LIVE", paused_at: null, current_question_started_at: new Date(cur.startedAt).toISOString(), current_question_deadline: new Date(cur.deadline).toISOString() })
    .eq("id", sessionId)
    .eq("status", "PAUSED")
    .select("id");
  if (!won?.length) return fail("The quiz is not paused.");

  await saveCurrent(sessionId, cur);
  if (!wasClosed) await scheduleQuestionClose(sessionId, cur.questionId, cur.deadline);
  const reveal = wasClosed ? await finalizeClose(sessionId, cur) : null;
  const phase = await buildPhase(s.quizId, cur, reveal);
  if (!phase) return fail("Question not found.");
  await publish(publicChannel(sessionId), "session_resumed", phase);
  return { ok: true, data: phase };
}

async function buildPhase(quizId: string, cur: CurrentQuestion, reveal: Reveal | null, pausedRemainingMs: number | null = null): Promise<QuestionPhase | null> {
  const questions = await loadQuestions(quizId);
  const q = questions[cur.index];
  if (!q) return null;
  return {
    question: toPublic(q, cur.index, questions.length),
    startedAt: cur.startedAt,
    deadline: cur.deadline,
    serverNow: Date.now(),
    pausedRemainingMs,
    reveal,
  };
}

/** Host: advance to the next question. Only allowed once the current one is closed. */
export async function nextQuestion(sessionId: string, fromIndex?: number): Promise<Result<QuestionPhase>> {
  const s = await hostSession(sessionId);
  if (!s) return fail("Session not found.");
  if (s.status !== "LIVE") return fail(s.status === "PAUSED" ? "Resume the quiz first." : "The quiz is not running.");
  const cur = await loadCurrent(sessionId);
  if (!cur) return fail("No question is running.");
  // Idempotent: a stale auto-advance (or double click) for an already-finished question must not skip ahead.
  if (fromIndex != null && cur.index !== fromIndex) return fail("Already moved on.");
  if (!isClosedAt(cur.deadline, Date.now())) return fail("Close the current question first.");
  const total = (await loadQuestions(s.quizId)).length;
  if (cur.index + 1 >= total) return fail("That was the last question. Finish the quiz instead.");
  return startQuestionAt(sessionId, s.quizId, cur.index + 1);
}

/** Host: end the quiz (any time after it started) and compute final ranks in one DB transaction. */
export async function endSession(sessionId: string): Promise<Result<null>> {
  if (!(await assertHost(sessionId))) return fail("Session not found.");
  const admin = createSupabaseAdminClient();
  const { data: won } = await admin
    .from("quiz_sessions")
    .update({ status: "COMPLETED", ended_at: new Date().toISOString(), paused_at: null })
    .eq("id", sessionId)
    .in("status", ["LIVE", "PAUSED"])
    .select("id");
  if (!won?.length) return fail("The quiz is not running.");

  await redis().del(keys.current(sessionId)); // no further answers can be accepted
  const { error } = await admin.rpc("finalize_session_results", { p_session_id: sessionId });
  await publish(publicChannel(sessionId), "session_ended", {});
  if (error) {
    console.error("[engine] finalize_session_results failed", error);
    return fail("The quiz ended, but final results could not be computed. Please retry from the results page.");
  }
  return { ok: true, data: null };
}

/** Public, key-free view used for page loads / reconnects. `participantId` adds that player's own answer. */
export async function getLiveState(sessionId: string, participantId?: string): Promise<LiveState> {
  const admin = createSupabaseAdminClient();
  const { data: s } = await admin
    .from("quiz_sessions")
    .select("quiz_id,status,paused_at,current_question_id,current_question_index,current_question_started_at,current_question_deadline")
    .eq("id", sessionId)
    .maybeSingle();
  if (!s) return { status: "CANCELLED", phase: null, myOptionId: null };
  const running = s.status === "LIVE" || s.status === "PAUSED";
  if (!running || !s.current_question_id || s.current_question_index == null || !s.current_question_started_at || !s.current_question_deadline) {
    return { status: s.status, phase: null, myOptionId: null };
  }

  const questions = await loadQuestions(s.quiz_id);
  const q = questions[s.current_question_index];
  if (!q) return { status: s.status, phase: null, myOptionId: null };

  const deadline = Date.parse(s.current_question_deadline);
  const pausedAt = s.status === "PAUSED" && s.paused_at ? Date.parse(s.paused_at) : null;
  const t = pausedAt ?? Date.now(); // a paused quiz is frozen at the moment it was paused
  const cur = toCurrent(q, s.current_question_index, Date.parse(s.current_question_started_at), deadline);
  const reveal = correctOf(q) && isClosedAt(deadline, t) ? await computeReveal(sessionId, cur) : null;

  let myOptionId: string | null = null;
  if (participantId) {
    const { data } = await admin.from("participant_answers").select("selected_option_id").eq("participant_id", participantId).eq("question_id", q.id).maybeSingle();
    myOptionId = data?.selected_option_id ?? null;
  }
  return {
    status: s.status,
    myOptionId,
    phase: {
      question: toPublic(q, s.current_question_index, questions.length),
      startedAt: cur.startedAt,
      deadline,
      serverNow: Date.now(),
      pausedRemainingMs: pausedAt != null ? Math.max(0, deadline - pausedAt) : null,
      reveal,
    },
  };
}

/** Host-only: how many answers have been received for a question. */
export async function getAnswerCount(sessionId: string, questionId: string): Promise<Result<number>> {
  if (!(await assertHost(sessionId))) return fail("Session not found.");
  const n = await redis().get<number>(keys.count(sessionId, questionId));
  return { ok: true, data: Number(n ?? 0) };
}
