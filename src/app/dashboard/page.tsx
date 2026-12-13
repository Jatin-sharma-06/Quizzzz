import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";
import { getAdmin, requireUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/db/supabase-server";

export const metadata = { title: "Dashboard - Quizzzz" };

export default async function DashboardPage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [{ data: profile }, admin] = await Promise.all([
    supabase.from("profiles").select("status").eq("id", user.id).maybeSingle(),
    getAdmin(),
  ]);
  const isAdmin = !!admin;
  const suspended = profile?.status === "suspended";
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-muted-foreground">Signed in as {user.email}</p>
        {suspended && (
          <Card className="mt-6 border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
            Your account is suspended. You can still view past quizzes and sessions, but creating, editing, or hosting quizzes is disabled.
          </Card>
        )}
        <Card className="mt-8">
          <h2 className="font-semibold">Your quizzes</h2>
          <p className="mt-1 text-sm text-muted-foreground">Create, edit, preview and publish quizzes.</p>
          <Button asChild className="mt-4">
            <Link href="/quizzes">Open my quizzes</Link>
          </Button>
        </Card>
        <Card className="mt-4">
          <h2 className="font-semibold">Your sessions</h2>
          <p className="mt-1 text-sm text-muted-foreground">Reopen live lobbies and review results of finished quizzes.</p>
          <Button asChild variant="outline" className="mt-4">
            <Link href="/sessions">Open my sessions</Link>
          </Button>
        </Card>
        {isAdmin && (
          <Card className="mt-4">
            <h2 className="font-semibold">Super Admin</h2>
            <p className="mt-1 text-sm text-muted-foreground">Manage users and quizzes, view platform stats and the audit log.</p>
            <Button asChild variant="outline" className="mt-4">
              <Link href="/mymamji">Open admin area</Link>
            </Button>
          </Card>
        )}
      </main>
    </>
  );
}
