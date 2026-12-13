import "server-only";
import { createSupabaseServerClient } from "@/server/db/supabase-server";
import type { QuizInput, QuestionInput } from "@/lib/validation/quiz";
import { parseSettings } from "@/lib/validation/quiz";
import type { EditableQuiz, QuizSummary, QuizStatus } from "@/lib/types/quiz";

/** Ownership is enforced by Postgres RLS (user-scoped client). Services map DB errors to safe messages. */
function friendly(error: { message?: string } | null): string {
  const m = error?.message ?? "";
  if (m.includes("QUIZ_HAS_SESSIONS")) return "This quiz has already been hosted, so its questions are locked. Duplicate the quiz to change them.";
  if (m.includes("NOT_FOUND")) return "Quiz or question not found.";
  if (m.includes("INVALID_")) return "Invalid question data.";
  return "Something went wrong. Please try again.";
}

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export async function listQuizzes(userId: string): Promise<QuizSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("quizzes")
    .select("id,title,category,difficulty,status,updated_at,questions(count)")
    .eq("creator_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Failed to load quizzes");
  return (data ?? []).map((q) => ({
    id: q.id,
    title: q.title,
    category: q.category,
    difficulty: q.difficulty,
    status: q.status,
    updated_at: q.updated_at,
    questionCount: (q.questions as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}

export async function getQuizForEdit(quizId: string): Promise<EditableQuiz | null> {
  const supabase = await createSupabaseServerClient();
  const { data: quiz, error } = await supabase
    .from("quizzes")
    .select(
      "id,creator_id,title,description,category,difficulty,instructions,visibility,status,settings," +
        "questions(id,question_text,question_order,points,time_limit_seconds,explanation," +
        "question_options(id,option_text,option_order),question_answer_keys(correct_option_id))",
    )
    .eq("id", quizId)
    .maybeSingle();
  if (error || !quiz) return null;

  const { count } = await supabase.from("quiz_sessions").select("id", { count: "exact", head: true }).eq("quiz_id", quizId);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const q = quiz as any;
  return {
    ...q,
    hasSessions: (count ?? 0) > 0,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    questions: (q.questions as any[])
      .sort((a, b) => a.question_order - b.question_order)
      .map((x) => {
        const key = Array.isArray(x.question_answer_keys) ? x.question_answer_keys[0] : x.question_answer_keys;
        return {
          id: x.id,
          question_text: x.question_text,
          question_order: x.question_order,
          points: x.points,
          time_limit_seconds: x.time_limit_seconds,
          explanation: x.explanation,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          options: [...x.question_options].sort((a: any, b: any) => a.option_order - b.option_order),
          correctOptionId: key?.correct_option_id ?? null,
        };
      }),
  };
}

export async function createQuiz(userId: string, input: QuizInput): Promise<Result<{ id: string }>> {
  const supabase = await createSupabaseServerClient();
  const { data: me } = await supabase.from("profiles").select("status").eq("id", userId).maybeSingle();
  if (me?.status !== "active") return fail("Your account is suspended.");
  const { data, error } = await supabase
    .from("quizzes")
    .insert({ creator_id: userId, ...input })
    .select("id")
    .single();
  if (error || !data) return fail(friendly(error));
  return { ok: true, data: { id: data.id } };
}

export async function updateQuiz(quizId: string, input: QuizInput): Promise<Result<null>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("quizzes").update(input).eq("id", quizId).select("id");
  if (error) return fail(friendly(error));
  if (!data?.length) return fail("Quiz not found.");
  return { ok: true, data: null };
}

export async function deleteQuiz(quizId: string): Promise<Result<null>> {
  const supabase = await createSupabaseServerClient();
  const { count } = await supabase
    .from("quiz_sessions")
    .select("id", { count: "exact", head: true })
    .eq("quiz_id", quizId)
    .in("status", ["CREATED", "WAITING", "LIVE", "PAUSED"]);
  if (count) return fail("End or cancel this quiz's active sessions before deleting it.");
  const { data, error } = await supabase.from("quizzes").delete().eq("id", quizId).select("id");
  if (error) return fail(friendly(error));
  if (!data?.length) return fail("Quiz not found.");
  return { ok: true, data: null };
}

export async function setQuizStatus(quizId: string, status: QuizStatus): Promise<Result<null>> {
  const supabase = await createSupabaseServerClient();
  if (status === "published") {
    const quiz = await getQuizForEdit(quizId);
    if (!quiz) return fail("Quiz not found.");
    if (quiz.questions.length === 0) return fail("Add at least one question before publishing.");
    if (quiz.questions.some((x) => !x.correctOptionId)) return fail("Every question needs a correct answer.");
  }
  const { data, error } = await supabase.from("quizzes").update({ status }).eq("id", quizId).select("id");
  if (error) return fail(friendly(error));
  if (!data?.length) return fail("Quiz not found.");
  return { ok: true, data: null };
}

export async function saveQuestion(quizId: string, questionId: string | null, input: QuestionInput): Promise<Result<{ id: string }>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("upsert_question", {
    p_quiz_id: quizId,
    p_question_id: questionId,
    p_text: input.questionText,
    p_points: input.points,
    p_time: input.timeLimitSeconds,
    p_explanation: input.explanation,
    p_options: input.options,
    p_correct_index: input.correctIndex,
  });
  if (error) return fail(friendly(error));
  return { ok: true, data: { id: data as string } };
}

export async function deleteQuestion(questionId: string): Promise<Result<null>> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("delete_question", { p_question_id: questionId });
  if (error) return fail(friendly(error));
  return { ok: true, data: null };
}

export async function reorderQuestions(quizId: string, ids: string[]): Promise<Result<null>> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("reorder_questions", { p_quiz_id: quizId, p_ids: ids });
  if (error) return fail(friendly(error));
  return { ok: true, data: null };
}

/** Creates an unlocked draft copy of a quiz and all its questions. */
export async function duplicateQuiz(userId: string, quizId: string): Promise<Result<{ id: string }>> {
  const supabase = await createSupabaseServerClient();
  const { data: me } = await supabase.from("profiles").select("status").eq("id", userId).maybeSingle();
  if (me?.status !== "active") return fail("Your account is suspended.");

  const src = await getQuizForEdit(quizId);
  if (!src) return fail("Quiz not found.");

  const suffix = " (Copy)";
  const title = src.title.length + suffix.length <= 120 ? src.title + suffix : src.title.slice(0, 120 - suffix.length).trimEnd() + suffix;

  const { data: created, error } = await supabase
    .from("quizzes")
    .insert({
      creator_id: userId,
      title,
      description: src.description,
      category: src.category,
      difficulty: src.difficulty,
      instructions: src.instructions,
      visibility: src.visibility,
      status: "draft",
      settings: parseSettings(src.settings),
    })
    .select("id")
    .single();
  if (error || !created) return fail(friendly(error));

  for (const q of src.questions) {
    const correctIndex = Math.max(
      0,
      q.options.findIndex((o) => o.id === q.correctOptionId),
    );
    const { error: qErr } = await supabase.rpc("upsert_question", {
      p_quiz_id: created.id,
      p_question_id: null,
      p_text: q.question_text,
      p_points: q.points,
      p_time: q.time_limit_seconds,
      p_explanation: q.explanation ?? "",
      p_options: q.options.map((o) => o.option_text),
      p_correct_index: correctIndex,
    });
    if (qErr) {
      await supabase.from("quizzes").delete().eq("id", created.id);
      return fail(friendly(qErr));
    }
  }
  return { ok: true, data: { id: created.id } };
}
