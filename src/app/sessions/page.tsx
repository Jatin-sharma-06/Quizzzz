import Link from "next/link";
import { SiteHeader } from "@/components/layout/site-header";
import { BackLink } from "@/components/layout/back-link";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/db/supabase-server";

export const metadata = { title: "Your sessions - Quizzzz" };
export const dynamic = "force-dynamic";

const LABEL: Record<string, string> = { WAITING: "Lobby open", CREATED: "Created", LIVE: "Live", PAUSED: "Paused", COMPLETED: "Finished", CANCELLED: "Cancelled" };

export default async function SessionsPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("quiz_sessions")
    .select("id,status,join_code,participant_count,created_at,ended_at,quizzes(title)")
    .eq("host_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <BackLink href="/dashboard">Dashboard</BackLink>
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
