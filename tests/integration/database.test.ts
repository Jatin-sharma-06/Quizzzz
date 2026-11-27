import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanupUser, createQuiz, createSession, createTestHost, type TestHost } from "../helpers/seed";

let host: TestHost;
let quiz: Awaited<ReturnType<typeof createQuiz>>;

const join = (sessionId: string, name: string) =>
  admin().rpc("join_session", { p_session_id: sessionId, p_name: name, p_normalized: name.toLowerCase(), p_token_hash: randomUUID(), p_extra: {} });

beforeAll(async () => {
  host = await createTestHost();
  quiz = await createQuiz(host.id, [
    { text: "Q1", options: ["a", "b"], correct: 0, points: 100 },
    { text: "Q2", options: ["a", "b"], correct: 1, points: 200 },
  ]);
});
afterAll(async () => {
  if (host) await cleanupUser(host.id);
});

describe("join_session / remove_participant", () => {
  it("joins, keeps participant_count exact, rejects duplicate names", async () => {
    const s = await createSession(host.id, quiz.id);
    expect((await join(s.id, "Alice")).error).toBeNull();
    expect((await join(s.id, "Bob")).error).toBeNull();
    const dup = await join(s.id, "alice");
    expect(dup.error?.message).toContain("NAME_TAKEN");
    const { data } = await admin().from("quiz_sessions").select("participant_count").eq("id", s.id).single();
    expect(data?.participant_count).toBe(2);
  });

  it("enforces capacity", async () => {
    const s = await createSession(host.id, quiz.id, { maxParticipants: 2 });
    await join(s.id, "p1");
    await join(s.id, "p2");
    expect((await join(s.id, "p3")).error?.message).toContain("SESSION_FULL");
  });

  it("is race-safe: 10 simultaneous joins into 5 seats give exactly 5", async () => {
    const s = await createSession(host.id, quiz.id, { maxParticipants: 5 });
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => join(s.id, `racer${i}`)));
    expect(results.filter((r) => !r.error)).toHaveLength(5);
    const { data } = await admin().from("quiz_sessions").select("participant_count").eq("id", s.id).single();
    expect(data?.participant_count).toBe(5);
  });

  it("only allows joining while the lobby is open", async () => {
    const s = await createSession(host.id, quiz.id);
    await admin().from("quiz_sessions").update({ status: "LIVE" }).eq("id", s.id);
    expect((await join(s.id, "late")).error?.message).toContain("SESSION_NOT_JOINABLE");
  });

  it("remove_participant frees the count once, and is idempotent", async () => {
    const s = await createSession(host.id, quiz.id);
    const { data: pid } = await join(s.id, "ToRemove");
    expect((await admin().rpc("remove_participant", { p_session_id: s.id, p_participant_id: pid })).data).toBe(true);
    expect((await admin().rpc("remove_participant", { p_session_id: s.id, p_participant_id: pid })).data).toBe(false);
    const { data } = await admin().from("quiz_sessions").select("participant_count").eq("id", s.id).single();
    expect(data?.participant_count).toBe(0);
  });
});

describe("answers", () => {
  it("allows only one answer per participant per question", async () => {
    const s = await createSession(host.id, quiz.id);
    const { data: pid } = await join(s.id, "Once");
    const q = quiz.questions[0];
    const row = {
      session_id: s.id,
      participant_id: pid,
      question_id: q.id,
      selected_option_id: q.optionIds[0],
      is_correct: true,
      points_awarded: 100,
      submitted_at: new Date().toISOString(),
      response_time_ms: 1000,
    };
    expect((await admin().from("participant_answers").insert(row)).error).toBeNull();
    const second = await admin().from("participant_answers").insert({ ...row, selected_option_id: q.optionIds[1], is_correct: false, points_awarded: 0 });
    expect(second.error?.code).toBe("23505");
  });
});

describe("standings and final results", () => {
  async function play() {
    const s = await createSession(host.id, quiz.id);
    const ids: Record<string, string> = {};
    for (const n of ["Ann", "Ben", "Cy", "Dee", "Gone"]) ids[n] = (await join(s.id, n)).data as string;
    const [q1, q2] = quiz.questions;
    const t0 = Date.now();
    const ans = (who: string, q: typeof q1, correct: boolean, ms: number, points: number) => ({
      session_id: s.id,
      participant_id: ids[who],
      question_id: q.id,
      selected_option_id: correct ? q.correctOptionId : q.optionIds.find((o) => o !== q.correctOptionId)!,
      is_correct: correct,
      points_awarded: correct ? points : 0,
      submitted_at: new Date(t0 + ms).toISOString(),
      response_time_ms: ms,
    });
    // Ann: 300 points, fast. Ben: 300 points, slower (rank 2). Cy and Dee: 100 each with identical times (tie). Gone: removed.
    const rows = [
      ans("Ann", q1, true, 1000, 100), ans("Ann", q2, true, 2000, 200),
      ans("Ben", q1, true, 3000, 100), ans("Ben", q2, true, 3000, 200),
      ans("Cy", q1, true, 1500, 100), ans("Cy", q2, false, 1000, 200),
      ans("Dee", q1, true, 1500, 100), ans("Dee", q2, false, 1000, 200),
      ans("Gone", q1, true, 500, 100), ans("Gone", q2, true, 500, 200),
    ];
    expect((await admin().from("participant_answers").insert(rows)).error).toBeNull();
    await admin().rpc("remove_participant", { p_session_id: s.id, p_participant_id: ids.Gone });
    return { s, ids };
  }

  it("ranks by score, then correct count, then time; exact ties share a rank; removed players are excluded", async () => {
    const { s } = await play();
    const { data, error } = await admin().rpc("session_standings", { p_session_id: s.id });
    expect(error).toBeNull();
    const by = Object.fromEntries((data as { display_name: string; rank: number; total_score: number }[]).map((r) => [r.display_name, r]));
    expect(by.Gone).toBeUndefined();
    expect(by.Ann).toMatchObject({ total_score: 300 });
    expect(Number(by.Ann.rank)).toBe(1);
    expect(Number(by.Ben.rank)).toBe(2);
    expect(Number(by.Cy.rank)).toBe(3);
    expect(Number(by.Dee.rank)).toBe(3); // identical result: shared rank, no invented winner
  });

  it("finalize_session_results matches live standings and is idempotent", async () => {
    const { s } = await play();
    const { data: live } = await admin().rpc("session_standings", { p_session_id: s.id });
    expect((await admin().rpc("finalize_session_results", { p_session_id: s.id })).error).toBeNull();
    expect((await admin().rpc("finalize_session_results", { p_session_id: s.id })).error).toBeNull(); // run twice
    const { data: final } = await admin().from("quiz_results").select("participant_id,rank,total_score").eq("session_id", s.id);
    expect(final).toHaveLength(4);
    for (const r of final!) {
      const l = (live as { participant_id: string; rank: number; total_score: number }[]).find((x) => x.participant_id === r.participant_id)!;
      expect(Number(r.rank)).toBe(Number(l.rank));
      expect(r.total_score).toBe(l.total_score);
    }
  });
});

describe("access control", () => {
  it("anonymous clients cannot call server-only functions or read tables", async () => {
    const s = await createSession(host.id, quiz.id);
    const a = anon();
    expect((await a.rpc("session_standings", { p_session_id: s.id })).error).not.toBeNull();
    expect((await a.rpc("finalize_session_results", { p_session_id: s.id })).error).not.toBeNull();
    expect((await a.rpc("join_session", { p_session_id: s.id, p_name: "x", p_normalized: "x", p_token_hash: "h", p_extra: {} })).error).not.toBeNull();
    for (const table of ["participants", "participant_answers", "question_answer_keys", "quiz_results", "quizzes"]) {
      const { data } = await a.from(table).select("*").limit(1);
      expect(data ?? []).toHaveLength(0); // an error is fine too: the point is that nothing is readable
    }
  });
});
