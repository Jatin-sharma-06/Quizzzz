import Link from "next/link";
import { Trophy } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { BackLink } from "@/components/layout/back-link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ResumeQuizButton } from "@/components/session/resume-quiz-button";
import { requireUser } from "@/server/auth/session";
import { listMyParticipations } from "@/server/services/participant-service";

export const metadata = { title: "Quiz history - Quizzzz" };
export const dynamic = "force-dynamic";

const SESSION_LABEL: Record<string, string> = {
  CREATED: "Created",
  WAITING: "Lobby open",
  LIVE: "Live",
  PAUSED: "Paused",
  COMPLETED: "Finished",
  CANCELLED: "Cancelled",
};

export default async function HistoryPage() {
  await requireUser();
  const rows = await listMyParticipations();

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
        <BackLink href="/dashboard">Dashboard</BackLink>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight">Quiz history</h1>
          <Button asChild size="sm">
            <Link href="/join">Join a quiz</Link>
          </Button>
        </div>

        {rows.length === 0 ? (
          <Card className="space-y-3 p-8 text-center">
            <p className="font-semibold">No played quizzes yet</p>
            <p className="text-sm text-muted-foreground">Quizzes you join while signed in will appear here with your scores and ranks.</p>
          </Card>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => {
              const open = ["WAITING", "LIVE", "PAUSED"].includes(r.sessionStatus) && r.participantStatus === "active";
              const statusText =
                r.participantStatus === "removed"
                  ? "Removed"
                  : r.participantStatus === "left"
                    ? "Left"
                    : (SESSION_LABEL[r.sessionStatus] ?? r.sessionStatus);

              return (
                <li key={r.participantId}>
                  <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-lg font-semibold">{r.quizTitle}</h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            r.sessionStatus === "COMPLETED" && r.participantStatus === "active"
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {statusText}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(r.joinedAt).toLocaleString()} · Joined as <span className="font-medium text-foreground">{r.displayName}</span> · code {r.joinCode}
                      </p>
                      {r.sessionStatus === "COMPLETED" && (
                        r.showResults && r.rank != null ? (
                          <p className="inline-flex items-center gap-1.5 text-sm font-medium">
                            <Trophy className="size-4 text-amber-500" />
                            Rank #{r.rank}
                            {r.totalPlayers ? ` of ${r.totalPlayers}` : ""} · {r.totalScore ?? 0} pts ({r.correctAnswers ?? 0} correct, {r.incorrectAnswers ?? 0} wrong,{" "}
                            {r.unansweredQuestions ?? 0} skipped)
                          </p>
                        ) : !r.showResults ? (
                          <p className="text-xs text-muted-foreground">Final results kept private by the host.</p>
                        ) : null
                      )}
                    </div>
                    {open && <ResumeQuizButton sessionId={r.sessionId} />}
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
