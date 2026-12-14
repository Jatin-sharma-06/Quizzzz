/** Redis key layout. Everything is namespaced by session so a whole session can be purged by prefix. */
export const keys = {
  /** JSON of the running question incl. the SECRET answer key. Never sent to clients. */
  current: (sessionId: string) => `s:${sessionId}:cur`,
  /** SET NX marker: exists once a participant has answered a question (dedupe). */
  answered: (sessionId: string, questionId: string, participantId: string) => `s:${sessionId}:a:${questionId}:${participantId}`,
  /** SET NX marker so a question's reveal is broadcast exactly once, however many closers fire. */
  closed: (sessionId: string, questionId: string) => `s:${sessionId}:closed:${questionId}`,
  /** Cached per-option answer counts once a question is closed. */
  revealCounts: (sessionId: string, questionId: string) => `s:${sessionId}:counts:${questionId}`,
  /** Cached session settings snapshot (immutable once created). */
  settings: (sessionId: string) => `s:${sessionId}:cfg`,
  /** Cached immutable question list for a hosted quiz. */
  questions: (quizId: string) => `q:${quizId}`,
  /** Number of answers received for a question. */
  count: (sessionId: string, questionId: string) => `s:${sessionId}:n:${questionId}`,
};

/** Leaderboard snapshot taken when a question closes (top 10 JSON) and each player's own line (hash participantId -> "rank,score,correct"). */
export const boardKeys = {
  top: (sessionId: string, questionId: string) => `s:${sessionId}:board:${questionId}`,
  mine: (sessionId: string, questionId: string) => `s:${sessionId}:boardme:${questionId}`,
};
