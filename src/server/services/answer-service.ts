import "server-only";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { redis } from "@/server/redis/client";
import { keys } from "@/server/redis/keys";
import { loadCurrent } from "./engine-service";
import { ANSWER_GRACE_MS } from "@/lib/types/live";
import type { ParticipantIdentity } from "@/server/auth/participant";

export type AnswerResult = { ok: true } | { ok: false; code: "closed" | "duplicate" | "invalid" | "error"; error: string };

/**
 * Hot path. Order matters:
 *  1. validate against the server-held question (never client data)  2. server clock decides timeliness
 *  3. Redis SET NX = fast dedupe  4. Postgres insert (unique participant+question = final guard)
 * Correctness is NOT returned: results are revealed when the question closes.
 */
export async function submitAnswer(me: ParticipantIdentity, questionId: string, optionId: string): Promise<AnswerResult> {
  const now = Date.now(); // server receive time: the only clock that counts
  const cur = await loadCurrent(me.sessionId);
  if (!cur || cur.questionId !== questionId) return { ok: false, code: "closed", error: "This question is no longer open." };
  if (cur.paused) return { ok: false, code: "closed", error: "The quiz is paused." };
  if (now >= cur.deadline + ANSWER_GRACE_MS) return { ok: false, code: "closed", error: "Time's up." };
  if (!cur.optionIds.includes(optionId)) return { ok: false, code: "invalid", error: "Invalid option." };

  const r = redis();
  let redisDedupeSet = false;
  try {
    const first = await r.set(keys.answered(me.sessionId, questionId, me.id), 1, { nx: true, ex: 60 * 60 * 6 });
    if (!first) return { ok: false, code: "duplicate", error: "You already answered this question." };
    redisDedupeSet = true;
  } catch (err) {
    // Redis blip: fall through to Postgres unique constraint (23505) so gameplay continues.
    console.warn("[answer] Redis dedupe unavailable, falling back to Postgres", err);
  }

  const isCorrect = optionId === cur.correctOptionId;
  const { error } = await createSupabaseAdminClient()
    .from("participant_answers")
    .insert({
      session_id: me.sessionId,
      participant_id: me.id,
      question_id: questionId,
      selected_option_id: optionId,
      is_correct: isCorrect,
      points_awarded: isCorrect ? cur.points : 0,
      submitted_at: new Date(now).toISOString(),
      response_time_ms: Math.max(0, Math.min(now - cur.startedAt, cur.timeLimitSeconds * 1000)),
    });

  if (error) {
    if (error.code === "23505") return { ok: false, code: "duplicate", error: "You already answered this question." };
    if (redisDedupeSet) {
      await r.del(keys.answered(me.sessionId, questionId, me.id)).catch(() => {}); // let the player retry
    }
    console.error("[answer] insert failed", error);
    return { ok: false, code: "error", error: "Could not save your answer. Please try again." };
  }

  await r.incr(keys.count(me.sessionId, questionId)).catch(() => {});
  return { ok: true };
}
