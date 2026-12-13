import Link from "next/link";
import { KeyRound, LogOut, Shield, User } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { SuspendedBanner } from "@/components/layout/suspended-banner";
import { BackLink } from "@/components/layout/back-link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProfileForm } from "@/components/auth/profile-form";
import { signOut } from "@/app/auth/actions";
import { getCurrentProfile, requireUser } from "@/server/auth/session";
import { listMyParticipations } from "@/server/services/participant-service";
import { createSupabaseServerClient } from "@/server/db/supabase-server";

export const metadata = { title: "Profile - Quizzzz" };
export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const [profile, quizCountRes, sessionCountRes, participations] = await Promise.all([
    getCurrentProfile(),
    supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("creator_id", user.id),
    supabase.from("quiz_sessions").select("id", { count: "exact", head: true }).eq("host_id", user.id),
    listMyParticipations(),
  ]);

  const displayName = profile?.displayName || "";
  const email = profile?.email || user.email || "";
  const roleLabel = profile?.role === "admin" ? "Super Admin" : "Quiz Creator";
  const isSuspended = profile?.status === "suspended";
  const initial = (displayName || email || "U").charAt(0).toUpperCase();

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
        <BackLink href="/dashboard">Dashboard</BackLink>
        {isSuspended && <SuspendedBanner className="mt-0" />}

        <Card className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-4">
            <div className="grid size-14 shrink-0 place-items-center rounded-full bg-primary/15 text-xl font-bold text-primary" aria-hidden>
              {initial}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl font-bold tracking-tight">{displayName || "Your profile"}</h1>
              <p className="truncate text-sm text-muted-foreground">{email}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-medium">
                {profile?.role === "admin" ? <Shield className="size-3.5 text-primary" /> : <User className="size-3.5" />}
                {roleLabel}
              </span>
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  isSuspended ? "bg-destructive/15 text-destructive" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                }`}
              >
                {isSuspended ? "Suspended" : "Active"}
              </span>
            </div>
          </div>

          <dl className="mt-6 grid gap-4 border-t border-border pt-5 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-muted-foreground">Quizzes created</dt>
              <dd className="mt-0.5 text-lg font-semibold">{quizCountRes.count ?? 0}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Sessions hosted</dt>
              <dd className="mt-0.5 text-lg font-semibold">{sessionCountRes.count ?? 0}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Quizzes played</dt>
              <dd className="mt-0.5 text-lg font-semibold">
                <Link href="/history" className="hover:underline">
                  {participations.length}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Member since</dt>
              <dd className="mt-0.5 text-lg font-semibold">
                {profile?.createdAt ? new Date(profile.createdAt).toLocaleDateString() : "—"}
              </dd>
            </div>
          </dl>
        </Card>

        <Card className="space-y-4 p-6 sm:p-8">
          <h2 className="text-lg font-semibold">Account details</h2>
          <ProfileForm defaultDisplayName={displayName} />
        </Card>

        <Card className="flex flex-wrap items-center justify-between gap-3 p-6 sm:p-8">
          <div>
            <h2 className="font-semibold">Security & session</h2>
            <p className="text-sm text-muted-foreground">Update your password or sign out of this browser.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/reset-password">
                <KeyRound className="size-4" /> Change password
              </Link>
            </Button>
            <form action={signOut}>
              <Button type="submit" variant="outline" size="sm">
                <LogOut className="size-4" /> Sign out
              </Button>
            </form>
          </div>
        </Card>
      </main>
    </>
  );
}
