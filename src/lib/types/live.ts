/** What clients may know about a running question. The correct answer is part of it ONLY after the question closes. */
export type PublicQuestion = {
  id: string;
  text: string;
  options: { id: string; text: string }[];
  points: number;
  timeLimitSeconds: number;
  index: number; // 0-based
  total: number;
};

/** Revealed only once a question is closed. counts = answers per option id. */
export type Leader = { rank: number; name: string; score: number; correct: number };

export type Reveal = {
  questionId: string;
  correctOptionId: string;
  counts: Record<string, number>;
  points: number;
  explanation: string | null;
  /** Top of the leaderboard after this question (top 10, empty when leaderboard mode is end_only). */
  leaders: Leader[];
  players: number;
};

/** A player's own position. Fetched per player from /api/standing, never broadcast. */
export type MyStanding = { rank: number; score: number; correct: number; players: number };

export type FinalRow = Leader & { incorrect: number; unanswered: number; totalTimeMs: number };
export type FinalResults = { rows: FinalRow[]; players: number; me: FinalRow | null };

/** A session still open this long after it was created is ended automatically (cancelled if unstarted, completed if running). */
export const SESSION_MAX_AGE_HOURS = 24;

/** Times are epoch ms from the SERVER clock. Clients use serverNow only to correct their countdown offset. */
export type QuestionPhase = {
  question: PublicQuestion;
  startedAt: number;
  deadline: number;
  serverNow: number;
  /** Set while the host has paused: the time left that the countdown must freeze at. */
  pausedRemainingMs: number | null;
  reveal: Reveal | null;
};

export type LiveState = {
  status: string; // WAITING | LIVE | PAUSED | COMPLETED | CANCELLED
  phase: QuestionPhase | null;
  myOptionId: string | null; // the viewing participant's own answer for the current question
};

/** Milliseconds after the deadline during which an in-flight answer is still accepted (network latency). */
export const ANSWER_GRACE_MS = 500;

/** After a question closes, the answer + leaderboard stay on screen this long before the next question starts automatically. */
export const REVEAL_MS = 8000;
