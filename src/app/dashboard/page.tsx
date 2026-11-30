import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";
import { getAdmin, requireUser } from "@/server/auth/session";

export const metadata = { title: "Dashboard - Quizzzz" };

export default async function DashboardPage() {
  const user = await requireUser();
  const isAdmin = !!(await getAdmin());
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-muted-foreground">Signed in as {user.email}</p>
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
