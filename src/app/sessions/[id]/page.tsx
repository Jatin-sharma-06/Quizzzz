import { notFound } from "next/navigation";
import { BackLink } from "@/components/layout/back-link";
import { SiteHeader } from "@/components/layout/site-header";
import { HostLobby } from "@/components/session/host-lobby";
import { requireUser } from "@/server/auth/session";
import { getHostSession } from "@/server/services/session-service";
import { getLiveState } from "@/server/services/engine-service";
import { expireStaleSessions } from "@/server/services/expiry-service";
import { SESSION_MAX_AGE_HOURS } from "@/lib/types/live";
import { publicEnv } from "@/lib/env";
import { uuidSchema } from "@/lib/validation/quiz";

export const metadata = { title: "Session - Quizzzz" };
export const dynamic = "force-dynamic";

export default async function HostSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  await requireUser();
  let session = await getHostSession(id); // RLS: null unless the caller hosts it (or is admin)
  if (!session) notFound();
  // Only the verified host/admin reaches here. If this session has been open for over 24h, end it now instead of waiting for the hourly job.
  const isStale =
    ["CREATED", "WAITING", "LIVE", "PAUSED"].includes(session.status) &&
    Date.parse(session.createdAt) < Date.now() - SESSION_MAX_AGE_HOURS * 3600_000;
  if (isStale && (await expireStaleSessions({ sessionId: session.id })).length) {
    session = (await getHostSession(id)) ?? session;
  }
  const live = await getLiveState(session.id);

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <BackLink href="/sessions">Your sessions</BackLink>
          <BackLink href={`/quizzes/${session.quizId}`}>Quiz</BackLink>
        </div>
        <HostLobby session={session} joinUrl={`${publicEnv.NEXT_PUBLIC_APP_URL}/join?code=${session.joinCode}`} initialPhase={live.phase} />
      </main>
    </>
  );
}
