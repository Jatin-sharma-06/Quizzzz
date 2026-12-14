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
    const client = anon();
    const { error: signErr } = await client.auth.signInWithPassword({ email: host.email, password: host.password });
    expect(signErr).toBeNull();
    const { error } = await client.rpc("reorder_questions", { p_quiz_id: q.id, p_ids: qs!.map((x) => x.id).reverse() });
    expect(error?.message).toContain("QUIZ_HAS_SESSIONS");
  });
});

describe("signed-in participant history (migration 9)", () => {
  it("links user_id, rotates token on active rejoin, lists history respecting showResults, and resumes", async () => {
    const player = await createTestHost();
    try {
      const client = anon();
      const { error: signErr } = await client.auth.signInWithPassword({ email: player.email, password: player.password });
      expect(signErr).toBeNull();

      // 1. Open session with showResults: true (default)
      const s1 = await createSession(host.id, quiz.id);
      const h1 = randomUUID();
      const { data: pid1, error: jErr1 } = await admin().rpc("join_session", {
        p_session_id: s1.id,
        p_name: "PlayerOne",
        p_normalized: "playerone",
        p_token_hash: h1,
        p_extra: {},
        p_user_id: player.id,
      });
      expect(jErr1).toBeNull();

      // Rejoining active seat rotates hash without adding a second seat
      const h2 = randomUUID();
      const { data: pid1Again } = await admin().rpc("join_session", {
        p_session_id: s1.id,
        p_name: "PlayerOne",
        p_normalized: "playerone",
        p_token_hash: h2,
        p_extra: {},
        p_user_id: player.id,
      });
      expect(pid1Again).toBe(pid1);
      const { data: sessRow } = await admin().from("quiz_sessions").select("participant_count").eq("id", s1.id).single();
      expect(sessRow?.participant_count).toBe(1);

      // Resume updates token hash and returns join code while open
      const h3 = randomUUID();
      const { data: resumedCode, error: resErr } = await client.rpc("resume_participation", { p_session_id: s1.id, p_token_hash: h3 });
      expect(resErr).toBeNull();
      expect(resumedCode).toBe(s1.code);

      // Complete s1 and finalize results
      await admin().from("quiz_sessions").update({ status: "COMPLETED" }).eq("id", s1.id);
      await admin().rpc("finalize_session_results", { p_session_id: s1.id });

      // 2. Second session with showResults: false
      const s2 = await createSession(host.id, quiz.id);
      await admin().from("quiz_sessions").update({ settings: { maxParticipants: 100, showResults: false } }).eq("id", s2.id);
      await admin().rpc("join_session", {
        p_session_id: s2.id,
        p_name: "PlayerOne",
        p_normalized: "playerone",
        p_token_hash: randomUUID(),
        p_extra: {},
        p_user_id: player.id,
      });
      await admin().from("quiz_sessions").update({ status: "COMPLETED" }).eq("id", s2.id);
      await admin().rpc("finalize_session_results", { p_session_id: s2.id });

      const { data: hist, error: hErr } = await client.rpc("my_participations");
      expect(hErr).toBeNull();
      expect(hist).toHaveLength(2);
      const row1 = (hist as { session_id: string; rank: number | null; show_results: boolean }[]).find((r) => r.session_id === s1.id);
      const row2 = (hist as { session_id: string; rank: number | null; show_results: boolean }[]).find((r) => r.session_id === s2.id);
      expect(row1?.show_results).toBe(true);
      expect(row1?.rank).toBe(1);
      expect(row2?.show_results).toBe(false);
      expect(row2?.rank).toBeNull();
    } finally {
      await cleanupUser(player.id);
    }
  });
});
