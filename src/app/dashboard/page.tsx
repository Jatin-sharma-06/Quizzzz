import Link from "next/link";
import { BarChart3, FileText, History, Radio, Shield, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/layout/site-header";
import { SuspendedBanner } from "@/components/layout/suspended-banner";
import { Card } from "@/components/ui/card";
import { getAdmin, getCurrentProfile, requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/db/supabase-server";
import { listMyParticipations } from "@/server/services/participant-service";

export const metadata = { title: "Dashboard - Quizzzz" };

export default async function DashboardPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [profile, admin, quizCountRes, sessionCountRes, participations] = await Promise.all([
    getCurrentProfile(),
    getAdmin(),
    supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("creator_id", user.id),
    supabase.from("quiz_sessions").select("id", { count: "exact", head: true }).eq("host_id", user.id),
    listMyParticipations(),
  ]);

  const isAdmin = !!admin;
  const suspended = profile?.status === "suspended";
  const email = profile?.email || user.email || "";
  const greetingName = profile?.displayName || email.split("@")[0] || "there";
  const who = profile?.displayName ? `${profile.displayName} (${email})` : email;

  const stats = [
    { icon: FileText, label: "Your quizzes", value: String(quizCountRes.count ?? 0), note: "Created" },
    { icon: Radio, label: "Sessions hosted", value: String(sessionCountRes.count ?? 0), note: "All time" },
    { icon: History, label: "Quizzes played", value: String(participations.length), note: "Saved history" },
    { icon: User, label: "Account status", value: suspended ? "Suspended" : "Active", note: isAdmin ? "Super Admin" : "Quiz Creator", ok: !suspended },
  ];

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Welcome back, {greetingName}</h1>
            <p className="mt-1 text-sm text-muted-foreground">Signed in as {who}</p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/profile">View profile</Link>
          </Button>
        </div>

        {suspended && <SuspendedBanner className="mt-0" />}

        {/* 4-column KPI strip */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map(({ icon: Icon, label, value, note, ok }) => (
            <Card key={label} className="p-5">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Icon className="size-4 text-primary" />
                {label}
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold tracking-tight">{value}</span>
                <span className={`text-xs font-semibold ${ok === false ? "text-destructive" : "text-success"}`}>{note}</span>
              </div>
            </Card>
          ))}
        </div>

        {/* Action cards */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold">Your quizzes</h2>
              <p className="mt-1 text-sm text-muted-foreground">Create, edit, preview, duplicate and publish quizzes.</p>
            </div>
            <Button asChild className="mt-5 w-fit">
              <Link href="/quizzes">Open my quizzes</Link>
            </Button>
          </Card>

          <Card className="flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="size-4 text-primary" />
                <h2 className="text-lg font-bold">Forms &amp; Polls</h2>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">Create Google-Forms-style surveys and voting polls with instant result bars and CSV/Excel exports.</p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/forms">Open forms</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/forms/new">New poll</Link>
              </Button>
            </div>
          </Card>

          <Card className="flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold">Your sessions</h2>
              <p className="mt-1 text-sm text-muted-foreground">Reopen live lobbies and review results of finished quizzes.</p>
            </div>
            <Button asChild variant="outline" className="mt-5 w-fit">
              <Link href="/sessions">Open my sessions</Link>
            </Button>
          </Card>

          <Card className="flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold">Quiz history</h2>
              <p className="mt-1 text-sm text-muted-foreground">View quizzes you joined while signed in, along with your scores and ranks.</p>
            </div>
            <Button asChild variant="outline" className="mt-5 w-fit">
              <Link href="/history">Open quiz history</Link>
            </Button>
          </Card>

          <Card className="flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-bold">Your profile</h2>
              <p className="mt-1 text-sm text-muted-foreground">Check your role, account status, and update your display name.</p>
            </div>
            <Button asChild variant="outline" className="mt-5 w-fit">
              <Link href="/profile">Open profile</Link>
            </Button>
          </Card>
        </div>

        {isAdmin && (
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                <Shield className="size-5" />
              </span>
              <div>
                <h2 className="font-bold">Super Admin</h2>
                <p className="text-sm text-muted-foreground">Manage users and quizzes, view platform stats and the audit log.</p>
              </div>
            </div>
            <Button asChild variant="outline">
              <Link href="/mymamji">Open admin area</Link>
            </Button>
          </Card>
        )}
      </main>
    </>
  );
}
