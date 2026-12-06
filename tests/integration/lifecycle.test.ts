import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, cleanupUser, createQuiz, createSession, createTestHost, type TestHost } from "../helpers/seed";

// Needs migrations 20260101000007 and 20260101000008 applied.
let host: TestHost;
let quiz: Awaited<ReturnType<typeof createQuiz>>;

const join = (sessionId: string, name: string) =>
  admin().rpc("join_session", { p_session_id: sessionId, p_name: name, p_normalized: name.toLowerCase(), p_token_hash: randomUUID(), p_extra: {} });
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
const statusOf = async (id: string) => (await admin().from("quiz_sessions").select("status").eq("id", id).single()).data?.status;

beforeAll(async () => {
  host = await createTestHost();
  quiz = await createQuiz(host.id, [{ text: "Q1", options: ["a", "b"], correct: 0, points: 100 }]);
});
afterAll(async () => {
  if (host) await cleanupUser(host.id);
});

describe("leave_participant", () => {
  it("in the lobby: frees the seat AND the name, and is idempotent", async () => {
    const s = await createSession(host.id, quiz.id);
    const { data: pid } = await join(s.id, "Leaver");
    expect((await admin().rpc("leave_participant", { p_session_id: s.id, p_participant_id: pid })).data).toBe(true);
    expect((await admin().rpc("leave_participant", { p_session_id: s.id, p_participant_id: pid })).data).toBe(false);
    const { data } = await admin().from("quiz_sessions").select("participant_count").eq("id", s.id).single();
    expect(data?.participant_count).toBe(0);
    expect((await join(s.id, "Leaver")).error).toBeNull(); // same name can be used again
  });

  it("after the quiz started: keeps the row as 'left' so answers still count", async () => {
    const s = await createSession(host.id, quiz.id);
    const { data: pid } = await join(s.id, "Quitter");
    await admin().from("quiz_sessions").update({ status: "LIVE" }).eq("id", s.id);
    expect((await admin().rpc("leave_participant", { p_session_id: s.id, p_participant_id: pid })).data).toBe(true);
    const { data } = await admin().from("participants").select("status").eq("id", pid).single();
    expect(data?.status).toBe("left");
  });

  it("cannot be called by anonymous clients", async () => {
    const { error } = await anon().rpc("leave_participant", { p_session_id: randomUUID(), p_participant_id: randomUUID() });
    expect(error).not.toBeNull();
  });
});

describe("expire_stale_sessions (24h auto-end)", () => {
  it("cancels an unstarted lobby older than 24h and leaves a fresh one alone", async () => {
    const old = await createSession(host.id, quiz.id);
    const fresh = await createSession(host.id, quiz.id);
    await admin().from("quiz_sessions").update({ created_at: hoursAgo(25) }).eq("id", old.id);

    const { data } = await admin().rpc("expire_stale_sessions", { p_hours: 24, p_session_id: null });
    expect(data).toEqual(expect.arrayContaining([{ expired_id: old.id, expired_status: "CANCELLED" }]));
    expect(await statusOf(old.id)).toBe("CANCELLED");
    expect(await statusOf(fresh.id)).toBe("WAITING");
  });

  it("completes a running session older than 24h and computes its final results", async () => {
    const s = await createSession(host.id, quiz.id);
    await join(s.id, "Runner");
    await admin().from("quiz_sessions").update({ status: "LIVE", created_at: hoursAgo(30) }).eq("id", s.id);

    const { data } = await admin().rpc("expire_stale_sessions", { p_hours: 24, p_session_id: s.id });
    expect(data).toEqual([{ expired_id: s.id, expired_status: "COMPLETED" }]);
    expect(await statusOf(s.id)).toBe("COMPLETED");
    const { count } = await admin().from("quiz_results").select("id", { count: "exact", head: true }).eq("session_id", s.id);
    expect(count).toBe(1);
    const { data: ev } = await admin().from("session_events").select("event_type").eq("session_id", s.id);
    expect(ev?.map((e) => e.event_type)).toContain("auto_expired");
  });

  it("is idempotent and never touches finished sessions", async () => {
    const s = await createSession(host.id, quiz.id);
    await admin().from("quiz_sessions").update({ status: "COMPLETED", created_at: hoursAgo(48) }).eq("id", s.id);
    const { data } = await admin().rpc("expire_stale_sessions", { p_hours: 24, p_session_id: s.id });
    expect(data).toEqual([]);
    expect(await statusOf(s.id)).toBe("COMPLETED");
  });

  it("rejects nonsense input and anonymous callers", async () => {
    expect((await admin().rpc("expire_stale_sessions", { p_hours: 0, p_session_id: null })).error?.message).toContain("INVALID_HOURS");
    expect((await anon().rpc("expire_stale_sessions", { p_hours: 24, p_session_id: null })).error).not.toBeNull();
  });
});

describe("hosted quiz lock (migration 7)", () => {
  it("blocks reordering a quiz that has been hosted", async () => {
    const q = await createQuiz(host.id, [
      { text: "A", options: ["x", "y"], correct: 0 },
      { text: "B", options: ["x", "y"], correct: 0 },
    ]);
    await createSession(host.id, q.id);
    const { data: qs } = await admin().from("questions").select("id").eq("quiz_id", q.id).order("question_order");
    const { error } = await admin().rpc("reorder_questions", { p_quiz_id: q.id, p_ids: qs!.map((x) => x.id).reverse() });
    // service role bypasses RLS but reorder_questions itself must still refuse
    expect(error?.message).toContain("QUIZ_HAS_SESSIONS");
  });
});
