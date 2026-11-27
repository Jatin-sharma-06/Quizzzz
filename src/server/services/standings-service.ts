import "server-only";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { redis } from "@/server/redis/client";
import { boardKeys, keys } from "@/server/redis/keys";
import type { FinalResults, FinalRow, Leader, MyStanding } from "@/lib/types/live";

const TTL = 60 * 60 * 6;
const TOP = 10;

type Board = { top: Leader[]; players: number };

/**
 * Leaderboard after a question. Computed once in Postgres, then cached per question in Redis, so 100+ players
 * asking "where am I?" cost one Redis hash read each (no database work).
 */
export async function getBoard(sessionId: string, questionId: string): Promise<Board> {
  const cached = await redis().get<Board | string>(boardKeys.top(sessionId, questionId));
  if (cached) return typeof cached === "string" ? (JSON.parse(cached) as Board) : cached;

  const { data, error } = await createSupabaseAdminClient().rpc("session_standings", { p_session_id: sessionId });
  if (error) throw new Error("Failed to compute standings");
  const rows = [...(data ?? [])].sort((a, b) => Number(a.rank) - Number(b.rank) || a.display_name.localeCompare(b.display_name));
  const board: Board = {
    players: rows.length,
    top: rows.slice(0, TOP).map((r) => ({ rank: Number(r.rank), name: r.display_name, score: r.total_score, correct: r.correct_answers })),
  };
  const mine: Record<string, string> = {};
  for (const r of rows) mine[r.participant_id] = `${r.rank},${r.total_score},${r.correct_answers}`;
  const p = redis().pipeline();
  p.set(boardKeys.top(sessionId, questionId), JSON.stringify(board), { ex: TTL });
  if (rows.length) {
    p.hset(boardKeys.mine(sessionId, questionId), mine);
    p.expire(boardKeys.mine(sessionId, questionId), TTL);
  }
  await p.exec();
  return board;
}

/** A player's own line after a CLOSED question. Returns null if that question is not closed yet (no peeking at live scores). */
export async function getMyStanding(sessionId: string, participantId: string, questionId: string): Promise<MyStanding | null> {
  if (!(await redis().exists(keys.closed(sessionId, questionId)))) return null;
  const board = await getBoard(sessionId, questionId);
  const raw = await redis().hget<string>(boardKeys.mine(sessionId, questionId), participantId);
  if (!raw) return null;
  const [rank, score, correct] = String(raw).split(",").map(Number);
  return { rank, score, correct, players: board.players };
}

type ResultRow = {
  participant_id: string;
  rank: number;
  total_score: number;
  correct_answers: number;
  incorrect_answers: number;
  unanswered_questions: number;
  total_response_time_ms: number;
  participants: { display_name: string } | { display_name: string }[] | null;
};

const toRow = (r: ResultRow): FinalRow => ({
  rank: r.rank,
  name: (Array.isArray(r.participants) ? r.participants[0] : r.participants)?.display_name ?? "Player",
  score: r.total_score,
  correct: r.correct_answers,
  incorrect: r.incorrect_answers,
  unanswered: r.unanswered_questions,
  totalTimeMs: Number(r.total_response_time_ms),
});

const COLS = "participant_id,rank,total_score,correct_answers,incorrect_answers,unanswered_questions,total_response_time_ms,participants(display_name)";

/** Final ranking from quiz_results. `limit` caps the rows (players get the top 10 + their own line; the host gets everyone). */
export async function getFinalResults(sessionId: string, opts: { limit?: number; participantId?: string } = {}): Promise<FinalResults> {
  const admin = createSupabaseAdminClient();
  let q = admin.from("quiz_results").select(COLS).eq("session_id", sessionId).order("rank", { ascending: true }).order("total_response_time_ms", { ascending: true });
  if (opts.limit) q = q.limit(opts.limit);
  const [{ data }, { count }] = await Promise.all([
    q,
    admin.from("quiz_results").select("id", { count: "exact", head: true }).eq("session_id", sessionId),
  ]);
  const rows = ((data ?? []) as unknown as ResultRow[]).map(toRow);
  let me: FinalRow | null = null;
  if (opts.participantId) {
    const { data: mine } = await admin.from("quiz_results").select(COLS).eq("session_id", sessionId).eq("participant_id", opts.participantId).maybeSingle();
    if (mine) me = toRow(mine as unknown as ResultRow);
  }
  return { rows, players: count ?? rows.length, me };
}
