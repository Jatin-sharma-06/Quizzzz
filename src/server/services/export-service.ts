import "server-only";
import ExcelJS from "exceljs";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { assertHost } from "./session-service";
import { getFinalResults } from "./standings-service";

/** Spreadsheet apps run text starting with = + - @ as formulas. Player names are untrusted, so neutralise them. */
export const safeCell = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

const csvEsc = (v: string | number) => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

type Data = {
  quizTitle: string;
  rows: { rank: number; name: string; score: number; correct: number; incorrect: number; unanswered: number; seconds: number }[];
  questions: QuestionStat[];
};

export type QuestionStat = { n: number; text: string; points: number; answered: number; correct: number };

/** Per-question answer stats for a session (paged, so large sessions are not cut off at 1000 rows). */
export async function questionStats(sessionId: string, quizId: string): Promise<QuestionStat[]> {
  const admin = createSupabaseAdminClient();
  const { data: qs } = await admin.from("questions").select("id,question_text,points").eq("quiz_id", quizId).eq("is_active", true).order("question_order");
  const stats = new Map<string, { answered: number; correct: number }>();
  for (let from = 0; ; from += 1000) {
    const { data } = await admin.from("participant_answers").select("question_id,is_correct").eq("session_id", sessionId).order("id").range(from, from + 999);
    for (const a of data ?? []) {
      const st = stats.get(a.question_id) ?? { answered: 0, correct: 0 };
      st.answered++;
      if (a.is_correct) st.correct++;
      stats.set(a.question_id, st);
    }
    if (!data || data.length < 1000) break;
  }
  return (qs ?? []).map((q, i) => ({ n: i + 1, text: q.question_text, points: q.points, ...(stats.get(q.id) ?? { answered: 0, correct: 0 }) }));
}

/** Host-only wrapper for the results screen. */
export async function hostQuestionStats(sessionId: string): Promise<QuestionStat[] | null> {
  if (!(await assertHost(sessionId))) return null;
  const { data: s } = await createSupabaseAdminClient().from("quiz_sessions").select("quiz_id").eq("id", sessionId).maybeSingle();
  return s ? questionStats(sessionId, s.quiz_id) : null;
}

async function load(sessionId: string): Promise<Data | null> {
  if (!(await assertHost(sessionId))) return null;
  const admin = createSupabaseAdminClient();
  const { data: s } = await admin.from("quiz_sessions").select("quiz_id,status,quizzes(title)").eq("id", sessionId).maybeSingle();
  if (!s || s.status !== "COMPLETED") return null;
  const quizzes = s.quizzes as { title: string } | { title: string }[] | null;
  const quizTitle = (Array.isArray(quizzes) ? quizzes[0] : quizzes)?.title ?? "Quiz";

  const results = await getFinalResults(sessionId);
  const rows = results.rows.map((r) => ({ rank: r.rank, name: r.name, score: r.score, correct: r.correct, incorrect: r.incorrect, unanswered: r.unanswered, seconds: Math.round(r.totalTimeMs / 100) / 10 }));

  const questions = await questionStats(sessionId, s.quiz_id);
  return { quizTitle, rows, questions };
}

const HEAD = ["Rank", "Name", "Score", "Correct", "Incorrect", "Unanswered", "Time on correct answers (s)"];

export async function exportCsv(sessionId: string): Promise<{ filename: string; body: string } | null> {
  const d = await load(sessionId);
  if (!d) return null;
  const lines = [HEAD.join(",")];
  for (const r of d.rows) lines.push([r.rank, safeCell(r.name), r.score, r.correct, r.incorrect, r.unanswered, r.seconds].map(csvEsc).join(","));
  return { filename: "results.csv", body: "﻿" + lines.join("\r\n") + "\r\n" };
}

export async function exportXlsx(sessionId: string): Promise<{ filename: string; body: Buffer } | null> {
  const d = await load(sessionId);
  if (!d) return null;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Results");
  ws.addRow(HEAD).font = { bold: true };
  for (const r of d.rows) ws.addRow([r.rank, safeCell(r.name), r.score, r.correct, r.incorrect, r.unanswered, r.seconds]);
  ws.columns.forEach((c, i) => (c.width = i === 1 ? 28 : 14));
  const qs = wb.addWorksheet("Questions");
  qs.addRow(["#", "Question", "Points", "Answered", "Correct", "% correct"]).font = { bold: true };
  for (const q of d.questions) qs.addRow([q.n, safeCell(q.text), q.points, q.answered, q.correct, q.answered ? Math.round((q.correct / q.answered) * 100) : 0]);
  qs.columns.forEach((c, i) => (c.width = i === 1 ? 60 : 12));
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return { filename: "results.xlsx", body: buf };
}
