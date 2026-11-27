import "server-only";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { getAdmin } from "@/server/auth/session";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export async function platformStats() {
  const admin = createSupabaseAdminClient();
  const head = (table: string) => admin.from(table).select("*", { count: "exact", head: true });
  const [users, quizzes, sessions, live, players, answers] = await Promise.all([
    head("profiles"),
    head("quizzes"),
    head("quiz_sessions"),
    head("quiz_sessions").in("status", ["LIVE", "PAUSED"]),
    head("participants"),
    head("participant_answers"),
  ]);
  return {
    users: users.count ?? 0,
    quizzes: quizzes.count ?? 0,
    sessions: sessions.count ?? 0,
    liveSessions: live.count ?? 0,
    players: players.count ?? 0,
    answers: answers.count ?? 0,
  };
}

export type AdminUser = { id: string; email: string; displayName: string; role: string; status: string; createdAt: string; quizCount: number };

export async function listUsers(): Promise<AdminUser[]> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("profiles").select("id,email,display_name,role,status,created_at,quizzes(count)").order("created_at", { ascending: false }).limit(500);
  return (data ?? []).map((p) => ({
    id: p.id,
    email: p.email,
    displayName: p.display_name,
    role: p.role,
    status: p.status,
    createdAt: p.created_at,
    quizCount: (p.quizzes as unknown as { count: number }[])?.[0]?.count ?? 0,
  }));
}

export type AdminQuiz = { id: string; title: string; status: string; createdAt: string; creator: string };

export async function listQuizzes(): Promise<AdminQuiz[]> {
  const { data } = await createSupabaseAdminClient().from("quizzes").select("id,title,status,created_at,profiles(email)").order("created_at", { ascending: false }).limit(500);
  return (data ?? []).map((q) => {
    const p = q.profiles as unknown as { email: string } | { email: string }[] | null;
    return { id: q.id, title: q.title, status: q.status, createdAt: q.created_at, creator: (Array.isArray(p) ? p[0] : p)?.email ?? "?" };
  });
}

export async function listAudit() {
  const { data } = await createSupabaseAdminClient()
    .from("audit_logs")
    .select("id,action,target_type,target_id,details,created_at,profiles(email)")
    .order("created_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((a) => {
    const p = a.profiles as unknown as { email: string } | { email: string }[] | null;
    return { id: a.id, action: a.action, target: `${a.target_type ?? ""} ${a.target_id ?? ""}`.trim(), details: JSON.stringify(a.details), at: a.created_at, actor: (Array.isArray(p) ? p[0] : p)?.email ?? "system" };
  });
}

async function audit(actorId: string, action: string, targetType: string, targetId: string, details: Record<string, unknown> = {}) {
  await createSupabaseAdminClient().from("audit_logs").insert({ actor_id: actorId, action, target_type: targetType, target_id: targetId, details });
}

/** Every mutation re-verifies that the caller is an active admin (never trusts the page that rendered the button). */
export async function setUserStatus(targetId: string, status: "active" | "suspended"): Promise<Result<null>> {
  const me = await getAdmin();
  if (!me) return fail("Not allowed.");
  if (me.id === targetId) return fail("You cannot change your own account.");
  const { error } = await createSupabaseAdminClient().from("profiles").update({ status }).eq("id", targetId);
  if (error) return fail("Could not update the user.");
  await audit(me.id, status === "suspended" ? "user.suspend" : "user.reactivate", "user", targetId);
  return { ok: true, data: null };
}

export async function setUserRole(targetId: string, role: "user" | "admin"): Promise<Result<null>> {
  const me = await getAdmin();
  if (!me) return fail("Not allowed.");
  if (me.id === targetId) return fail("You cannot change your own role.");
  const { error } = await createSupabaseAdminClient().from("profiles").update({ role }).eq("id", targetId);
  if (error) return fail("Could not update the user.");
  await audit(me.id, role === "admin" ? "user.promote" : "user.demote", "user", targetId);
  return { ok: true, data: null };
}

export async function setQuizStatus(quizId: string, status: "archived" | "draft"): Promise<Result<null>> {
  const me = await getAdmin();
  if (!me) return fail("Not allowed.");
  const { error } = await createSupabaseAdminClient().from("quizzes").update({ status }).eq("id", quizId);
  if (error) return fail("Could not update the quiz.");
  await audit(me.id, status === "archived" ? "quiz.archive" : "quiz.unarchive", "quiz", quizId);
  return { ok: true, data: null };
}
