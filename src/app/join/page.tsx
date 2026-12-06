import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { getParticipant } from "@/server/auth/participant";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { BackLink } from "@/components/layout/back-link";
import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";
import { JoinForm } from "@/components/session/join-form";

export const metadata = { title: "Join a quiz - Quizzzz" };

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ code?: string; removed?: string }> }) {
  const { code, removed } = await searchParams;
  const user = await getCurrentUser();

  // Pressing Back from the quiz lands here. A player who is still inside an open quiz goes straight back to it
  // (instead of a form that can only fail with "name taken" or create a ghost player). "Leave quiz" is the way out.
  const me = await getParticipant();
  if (me?.status === "active") {
    const { data: s } = await createSupabaseAdminClient().from("quiz_sessions").select("join_code,status").eq("id", me.sessionId).maybeSingle();
    if (s && ["WAITING", "LIVE", "PAUSED"].includes(s.status)) redirect(`/play/${s.join_code}`);
  }
  const initial = (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return (
    <>
      <SiteHeader signedIn={!!user} />
      <main className="mx-auto max-w-md space-y-4 px-4 py-12">
        <BackLink href="/">Home</BackLink>
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-bold">Join a quiz</h1>
          <p className="mb-6 mt-2 text-sm text-muted-foreground">Enter the code shown by the host.</p>
          <JoinForm initialCode={initial} notice={removed ? "The host removed you from the quiz." : undefined} />
        </Card>
      </main>
    </>
  );
}
