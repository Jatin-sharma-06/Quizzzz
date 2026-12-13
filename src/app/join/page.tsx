import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/server/auth/session";
import { getParticipant } from "@/server/auth/participant";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { BackLink } from "@/components/layout/back-link";
import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";
import { JoinForm } from "@/components/session/join-form";

export const metadata = { title: "Join a quiz - Quizzzz" };

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ code?: string; removed?: string }> }) {
  const { code, removed } = await searchParams;
  const profile = await getCurrentProfile();

  // Pressing Back from the quiz lands here. A player who is still inside an open quiz goes straight back to it
  // (instead of a form that can only fail with "name taken" or create a ghost player). "Leave quiz" is the way out.
  const me = await getParticipant();
  if (me?.status === "active") {
    const { data: s } = await createSupabaseAdminClient().from("quiz_sessions").select("join_code,status").eq("id", me.sessionId).maybeSingle();
    if (s && ["WAITING", "LIVE", "PAUSED"].includes(s.status)) redirect(`/play/${s.join_code}`);
  }
  const initial = (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const loginNext = encodeURIComponent(initial ? `/join?code=${initial}` : "/join");
  return (
    <>
      <SiteHeader signedIn={!!profile} />
      <main className="mx-auto max-w-md space-y-4 px-4 py-12">
        <BackLink href="/">Home</BackLink>
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-bold">Join a quiz</h1>
          <p className="mb-6 mt-2 text-sm text-muted-foreground">Enter the code shown by the host.</p>
          <JoinForm
            initialCode={initial}
            initialName={profile?.displayName ?? ""}
            notice={removed ? "The host removed you from the quiz." : undefined}
          />
          <p className="mt-5 border-t border-border pt-4 text-center text-xs text-muted-foreground">
            {profile ? (
              <>
                Signed in as <span className="font-medium text-foreground">{profile.email}</span> — this quiz will be saved to your{" "}
                <Link href="/history" className="underline hover:text-foreground">
                  history
                </Link>
                .
              </>
            ) : (
              <>
                Playing as guest. Want to save your scores and history?{" "}
                <Link href={`/login?next=${loginNext}`} className="font-medium text-foreground underline">
                  Sign in
                </Link>
              </>
            )}
          </p>
        </Card>
      </main>
    </>
  );
}
