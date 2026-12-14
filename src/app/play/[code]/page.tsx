import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { ParticipantLobby } from "@/components/session/participant-lobby";
import { getParticipant } from "@/server/auth/participant";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { getLiveState } from "@/server/services/engine-service";
import { expireStaleSessions } from "@/server/services/expiry-service";
import { SESSION_MAX_AGE_HOURS } from "@/lib/types/live";
import { parseSettings } from "@/lib/validation/quiz";
import { joinCodeSchema } from "@/lib/validation/session";

export const metadata = { title: "Playing - Quizzzz" };
export const dynamic = "force-dynamic";

export default async function PlayPage({ params }: { params: Promise<{ code: string }> }) {
  const parsed = joinCodeSchema.safeParse((await params).code);
  if (!parsed.success) redirect("/join");
  const me = await getParticipant();
  if (!me) redirect(`/join?code=${parsed.data}`);
  if (me.status === "removed") redirect("/join?removed=1");
  if (me.status !== "active") redirect("/join");

  const admin = createSupabaseAdminClient();
  let { data: session } = await admin
    .from("quiz_sessions")
    .select("id,join_code,status,created_at,participant_count,settings,quizzes(title,instructions)")
    .eq("id", me.sessionId)
    .maybeSingle();
  // The cookie must belong to THIS code's session.
  if (!session || session.join_code !== parsed.data) redirect(`/join?code=${parsed.data}`);
  const isStale =
    ["CREATED", "WAITING", "LIVE", "PAUSED"].includes(session.status) &&
    Date.parse(session.created_at) < Date.now() - SESSION_MAX_AGE_HOURS * 3600_000;
  if (isStale && (await expireStaleSessions({ sessionId: session.id })).length) {
    session = (await admin.from("quiz_sessions").select("id,join_code,status,created_at,participant_count,settings,quizzes(title,instructions)").eq("id", me.sessionId).maybeSingle()).data ?? session;
  }
  const live = await getLiveState(session.id, me.id);
  const quiz = session.quizzes as unknown as { title: string; instructions: string } | null;
  const settings = parseSettings(session.settings);

  return (
    <>
      <SiteHeader signedIn={false} variant="player" />
      <main className="mx-auto max-w-lg px-4 py-12">
        <ParticipantLobby
          sessionId={session.id}
          myId={me.id}
          myName={me.displayName}
          quizTitle={quiz?.title ?? "Quiz"}
          instructions={quiz?.instructions ?? ""}
          initialStatus={session.status}
          initialPhase={live.phase}
          initialMyOptionId={live.myOptionId}
          initialCount={session.participant_count}
          leaderboardMode={settings.leaderboard}
          showResults={settings.showResults}
        />
      </main>
    </>
  );
}
