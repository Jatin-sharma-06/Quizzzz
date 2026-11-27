"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/session";
import * as sessions from "@/server/services/session-service";
import * as engine from "@/server/services/engine-service";
import { hostQuestionStats, type QuestionStat } from "@/server/services/export-service";
import { getFinalResults } from "@/server/services/standings-service";
import type { FinalResults, QuestionPhase, Reveal } from "@/lib/types/live";
import { uuidSchema } from "@/lib/validation/quiz";

type Res<T = null> = { ok: true; data: T } | { ok: false; error: string };
const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });

export async function createSessionAction(quizId: unknown): Promise<Res<{ id: string }>> {
  const user = await getCurrentUser();
  if (!user) return bad("Please sign in.");
  const id = uuidSchema.safeParse(quizId);
  if (!id.success) return bad("Invalid quiz.");
  const res = await sessions.createSession(user.id, id.data);
  if (!res.ok) return res;
  return { ok: true, data: { id: res.data.id } };
}

export async function cancelSessionAction(sessionId: unknown): Promise<Res> {
  const user = await getCurrentUser();
  if (!user) return bad("Please sign in.");
  const id = uuidSchema.safeParse(sessionId);
  if (!id.success) return bad("Invalid session.");
  const res = await sessions.cancelSession(id.data);
  if (res.ok) revalidatePath(`/sessions/${id.data}`);
  return res;
}

export async function removeParticipantAction(sessionId: unknown, participantId: unknown): Promise<Res> {
  const user = await getCurrentUser();
  if (!user) return bad("Please sign in.");
  const s = uuidSchema.safeParse(sessionId);
  const p = uuidSchema.safeParse(participantId);
  if (!s.success || !p.success) return bad("Invalid request.");
  return sessions.removeParticipant(s.data, p.data);
}

export async function startSessionAction(sessionId: unknown): Promise<Res<QuestionPhase>> {
  const user = await getCurrentUser();
  if (!user) return bad("Please sign in.");
  const id = uuidSchema.safeParse(sessionId);
  if (!id.success) return bad("Invalid session.");
  return engine.startSession(id.data);
}

export async function listParticipantsAction(sessionId: unknown): Promise<Res<{ id: string; displayName: string; joinedAt: string }[]>> {
  const user = await getCurrentUser();
  if (!user) return bad("Please sign in.");
  const id = uuidSchema.safeParse(sessionId);
  if (!id.success) return bad("Invalid session.");
  const list = await sessions.listParticipants(id.data);
  return list ? { ok: true, data: list } : bad("Session not found.");
}

export async function getAnswerCountAction(sessionId: unknown, questionId: unknown): Promise<Res<number>> {
  const user = await getCurrentUser();
  if (!user) return bad("Please sign in.");
  const s = uuidSchema.safeParse(sessionId);
  const q = uuidSchema.safeParse(questionId);
  if (!s.success || !q.success) return bad("Invalid request.");
  return engine.getAnswerCount(s.data, q.data);
}

/** Shared guard for host-only live controls. */
async function hostId(sessionId: unknown): Promise<{ id: string } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "Please sign in." };
  const id = uuidSchema.safeParse(sessionId);
  return id.success ? { id: id.data } : { error: "Invalid session." };
}

export async function closeQuestionAction(sessionId: unknown): Promise<Res<Reveal>> {
  const h = await hostId(sessionId);
  return "error" in h ? bad(h.error) : engine.closeNow(h.id);
}

/** Fallback closer: the host's browser calls this when the timer hits zero. Idempotent. */
export async function closeIfExpiredAction(sessionId: unknown): Promise<Res<Reveal | null>> {
  const h = await hostId(sessionId);
  return "error" in h ? bad(h.error) : engine.hostCloseIfExpired(h.id);
}

export async function pauseSessionAction(sessionId: unknown): Promise<Res<{ remainingMs: number }>> {
  const h = await hostId(sessionId);
  return "error" in h ? bad(h.error) : engine.pauseSession(h.id);
}

export async function resumeSessionAction(sessionId: unknown): Promise<Res<QuestionPhase>> {
  const h = await hostId(sessionId);
  return "error" in h ? bad(h.error) : engine.resumeSession(h.id);
}

export async function nextQuestionAction(sessionId: unknown, fromIndex?: number): Promise<Res<QuestionPhase>> {
  const h = await hostId(sessionId);
  return "error" in h ? bad(h.error) : engine.nextQuestion(h.id, typeof fromIndex === "number" ? fromIndex : undefined);
}

export async function endSessionAction(sessionId: unknown): Promise<Res> {
  const h = await hostId(sessionId);
  if ("error" in h) return bad(h.error);
  const res = await engine.endSession(h.id);
  if (res.ok) revalidatePath(`/sessions/${h.id}`);
  return res;
}

/** Host: the full final ranking (everyone). */
export async function getFinalResultsAction(sessionId: unknown): Promise<Res<FinalResults>> {
  const h = await hostId(sessionId);
  if ("error" in h) return bad(h.error);
  if (!(await sessions.assertHost(h.id))) return bad("Session not found.");
  return { ok: true, data: await getFinalResults(h.id) };
}

export async function getQuestionStatsAction(sessionId: unknown): Promise<Res<QuestionStat[]>> {
  const h = await hostId(sessionId);
  if ("error" in h) return bad(h.error);
  const data = await hostQuestionStats(h.id);
  return data ? { ok: true, data } : bad("Session not found.");
}
