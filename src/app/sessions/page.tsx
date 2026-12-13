import Link from "next/link";
import { SiteHeader } from "@/components/layout/site-header";
import { SuspendedBanner } from "@/components/layout/suspended-banner";
import { BackLink } from "@/components/layout/back-link";
import { Card } from "@/components/ui/card";
import { isSuspended, requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/db/supabase-server";
import { expireStaleSessions } from "@/server/services/expiry-service";
import { SESSION_MAX_AGE_HOURS } from "@/lib/types/live";

export const metadata = { title: "Your sessions - Quizzzz" };
export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = { WAITING: "Lobby open", CREATED: "Created", LIVE: "Live", PAUSED: "Paused", COMPLETED: "Finished", CANCELLED: "Cancelled" };

export default async function SessionsPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [{ data }, suspended] = await Promise.all([
    supabase
      .from("quiz_sessions")
      .select("id,status,join_code,participant_count,created_at,ended_at,quizzes(title)")
      .eq("host_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100),
    isSuspended(user.id),
  ]);

  const cutoff = Date.now() - SESSION_MAX_AGE_HOURS * 3600_000;
  const staleIds = (data ?? [])
    .filter((s) => ["CREATED", "WAITING", "LIVE", "PAUSED"].includes(s.status) && Date.parse(s.created_at) < cutoff)
    .map((s) => s.id);
  if (staleIds.length) {
    const expired = new Map<string, string>();
    await Promise.all(
      staleIds.map(async (id) => {
        for (const r of await expireStaleSessions({ sessionId: id })) expired.set(r.id, r.status);
      }),
    );
    for (const s of data ?? []) {
      const next = expired.get(s.id);
      if (next) s.status = next;
    }
  }

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <BackLink href="/dashboard">Dashboard</BackLink>
        {suspended && <SuspendedBanner className="mt-0" />}
        <h1 className="text-3xl font-bold tracking-tight">Your sessions</h1>
        {!data?.length ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">No sessions yet. Open a published quiz and press &ldquo;Host live&rdquo;.</Card>
        ) : (
          <ul className="space-y-2">
            {data.map((s) => {
              const q = s.quizzes as { title: string } | { title: string }[] | null;
              const title = (Array.isArray(q) ? q[0] : q)?.title ?? "Quiz";
              const done = s.status === "COMPLETED";
              return (
                <li key={s.id}>
                  <Link href={`/sessions/${s.id}`} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 transition hover:border-primary">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{title}</span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(s.created_at).toLocaleString()} · {s.participant_count} players · code {s.join_code}
                      </span>
                    </span>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${done ? "bg-emerald-500/15" : "bg-muted"}`}>{LABEL[s.status] ?? s.status}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
