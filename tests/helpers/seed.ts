import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { loadEnv } from "./env";

loadEnv();

/**
 * Test data helpers. EVERYTHING a test creates hangs off one throw-away auth user (emails end in @quizzzz.test),
 * so `cleanupUser` removes it all through ON DELETE CASCADE (profile, quizzes, sessions, participants, answers, results).
 * Tests never touch rows they did not create.
 */
export function admin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase env vars missing: fill .env.local first.");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function anon(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
}

export type TestHost = { id: string; email: string; password: string };

export async function createTestHost(): Promise<TestHost> {
  const email = `e2e-${randomUUID().slice(0, 8)}@quizzzz.test`;
  const password = `Pw-${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: "Test Host" } });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  return { id: data.user.id, email, password };
}

export async function cleanupUser(id: string) {
  await admin().auth.admin.deleteUser(id);
}

export type SeedQuestion = { text: string; options: string[]; correct: number; points?: number; seconds?: number };

/** Inserts a PUBLISHED quiz with its questions, options and answer keys (what the quiz builder would store). */
export async function createQuiz(hostId: string, questions: SeedQuestion[], title = "E2E Quiz") {
  const db = admin();
  const { data: quiz, error } = await db.from("quizzes").insert({ creator_id: hostId, title, status: "published" }).select("id").single();
  if (error || !quiz) throw new Error(`quiz insert failed: ${error?.message}`);
  const out: { id: string; optionIds: string[]; correctOptionId: string }[] = [];
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const { data: qr, error: qe } = await db
      .from("questions")
      .insert({ quiz_id: quiz.id, question_text: q.text, question_order: i, points: q.points ?? 100, time_limit_seconds: q.seconds ?? 5 })
      .select("id")
      .single();
    if (qe || !qr) throw new Error(`question insert failed: ${qe?.message}`);
    const { data: opts, error: oe } = await db
      .from("question_options")
      .insert(q.options.map((t, n) => ({ question_id: qr.id, option_text: t, option_order: n })))
      .select("id,option_order");
    if (oe || !opts) throw new Error(`options insert failed: ${oe?.message}`);
    const sorted = [...opts].sort((a, b) => a.option_order - b.option_order);
    const { error: ke } = await db.from("question_answer_keys").insert({ question_id: qr.id, correct_option_id: sorted[q.correct].id });
    if (ke) throw new Error(`answer key insert failed: ${ke.message}`);
    out.push({ id: qr.id, optionIds: sorted.map((o) => o.id), correctOptionId: sorted[q.correct].id });
  }
  return { id: quiz.id as string, questions: out };
}

/** A session in WAITING state (lobby open), as the app creates it. */
export async function createSession(hostId: string, quizId: string, opts: { joinCode?: string; maxParticipants?: number } = {}) {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const code = opts.joinCode ?? Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
  const { data, error } = await admin()
    .from("quiz_sessions")
    .insert({ quiz_id: quizId, host_id: hostId, join_code: code, status: "WAITING", settings: { maxParticipants: opts.maxParticipants ?? 100 } })
    .select("id,join_code")
    .single();
  if (error || !data) throw new Error(`session insert failed: ${error?.message}`);
  return { id: data.id as string, code: data.join_code as string };
}
