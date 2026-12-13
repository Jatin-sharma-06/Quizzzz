"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/session";
import * as quizzes from "@/server/services/quiz-service";
import { questionSchema, quizSchema, reorderSchema, uuidSchema } from "@/lib/validation/quiz";

type Res<T = null> = { ok: true; data: T } | { ok: false; error: string };
const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Every action: authenticate, validate with Zod, then delegate. Row ownership is enforced by RLS. */
async function authed() {
  return getCurrentUser();
}

export async function createQuizAction(input: unknown): Promise<Res<{ id: string }>> {
  const user = await authed();
  if (!user) return bad("Please sign in.");
  const parsed = quizSchema.safeParse(input);
  if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? "Invalid quiz.");
  const res = await quizzes.createQuiz(user.id, parsed.data);
  if (res.ok) revalidatePath("/quizzes");
  return res;
}

export async function updateQuizAction(quizId: unknown, input: unknown): Promise<Res> {
  const user = await authed();
  if (!user) return bad("Please sign in.");
  const id = uuidSchema.safeParse(quizId);
  const parsed = quizSchema.safeParse(input);
  if (!id.success || !parsed.success) return bad(parsed.success ? "Invalid quiz." : (parsed.error.issues[0]?.message ?? "Invalid quiz."));
  const res = await quizzes.updateQuiz(id.data, parsed.data);
  if (res.ok) revalidatePath(`/quizzes/${id.data}`);
  return res;
}

export async function deleteQuizAction(quizId: unknown): Promise<Res> {
  const user = await authed();
  if (!user) return bad("Please sign in.");
  const id = uuidSchema.safeParse(quizId);
  if (!id.success) return bad("Invalid quiz.");
  const res = await quizzes.deleteQuiz(id.data);
  if (res.ok) revalidatePath("/quizzes");
  return res;
}

export async function setStatusAction(quizId: unknown, status: unknown): Promise<Res> {
  const user = await authed();
  if (!user) return bad("Please sign in.");
  const id = uuidSchema.safeParse(quizId);
  if (!id.success || (status !== "draft" && status !== "published" && status !== "archived")) return bad("Invalid request.");
  const res = await quizzes.setQuizStatus(id.data, status);
  if (res.ok) revalidatePath(`/quizzes/${id.data}`);
  return res;
}

export async function saveQuestionAction(quizId: unknown, questionId: unknown, input: unknown): Promise<Res<{ id: string }>> {
  const user = await authed();
  if (!user) return bad("Please sign in.");
  const qz = uuidSchema.safeParse(quizId);
  const qn = questionId === null ? { success: true as const, data: null } : uuidSchema.safeParse(questionId);
  const parsed = questionSchema.safeParse(input);
  if (!qz.success || !qn.success) return bad("Invalid request.");
  if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? "Invalid question.");
  const res = await quizzes.saveQuestion(qz.data, qn.data, parsed.data);
  if (res.ok) revalidatePath(`/quizzes/${qz.data}`);
  return res;
}

export async function deleteQuestionAction(quizId: unknown, questionId: unknown): Promise<Res> {
  const user = await authed();
  if (!user) return bad("Please sign in.");
  const qz = uuidSchema.safeParse(quizId);
  const qn = uuidSchema.safeParse(questionId);
  if (!qz.success || !qn.success) return bad("Invalid request.");
  const res = await quizzes.deleteQuestion(qn.data);
  if (res.ok) revalidatePath(`/quizzes/${qz.data}`);
  return res;
}

export async function reorderQuestionsAction(quizId: unknown, ids: unknown): Promise<Res> {
  const user = await authed();
  if (!user) return bad("Please sign in.");
  const qz = uuidSchema.safeParse(quizId);
  const list = reorderSchema.safeParse(ids);
  if (!qz.success || !list.success) return bad("Invalid request.");
  const res = await quizzes.reorderQuestions(qz.data, list.data);
  if (res.ok) revalidatePath(`/quizzes/${qz.data}`);
  return res;
}

export async function duplicateQuizAction(quizId: unknown): Promise<Res<{ id: string }>> {
  const user = await authed();
  if (!user) return bad("Please sign in.");
  const id = uuidSchema.safeParse(quizId);
  if (!id.success) return bad("Invalid quiz.");
  const res = await quizzes.duplicateQuiz(user.id, id.data);
  if (res.ok) revalidatePath("/quizzes");
  return res;
}
