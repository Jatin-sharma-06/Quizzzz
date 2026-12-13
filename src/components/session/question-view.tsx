"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Pause, Timer, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useCountdown } from "@/lib/realtime/use-countdown";
import { Leaderboard } from "./leaderboard";
import type { Leader, MyStanding, QuestionPhase } from "@/lib/types/live";

const COLORS = ["bg-rose-500/15 border-rose-500/40", "bg-sky-500/15 border-sky-500/40", "bg-amber-500/15 border-amber-500/40", "bg-emerald-500/15 border-emerald-500/40", "bg-violet-500/15 border-violet-500/40", "bg-pink-500/15 border-pink-500/40"];

export function QuestionView({
  phase,
  offset,
  initialOptionId,
  showLeaderboard = true,
  previousLeaders = [],
}: {
  phase: QuestionPhase;
  offset: number;
  initialOptionId: string | null;
  showLeaderboard?: boolean;
  previousLeaders?: Leader[];
}) {
  const q = phase.question;
  const reveal = phase.reveal;
  const paused = phase.pausedRemainingMs != null;
  const ticking = useCountdown(phase.deadline, offset);
  const left = paused ? Math.ceil((phase.pausedRemainingMs ?? 0) / 1000) : ticking;
  const [chosen, setChosen] = useState<string | null>(initialOptionId);
  useEffect(() => {
    if (initialOptionId) setChosen(initialOptionId);
  }, [initialOptionId]);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const over = left <= 0 || !!reveal;
  const locked = chosen !== null || pendingId !== null || paused;
  const [standing, setStanding] = useState<MyStanding | null>(null);
  const revealed = !!reveal;

  // After the reveal: fetch my own rank (one Redis read server-side). Retries briefly if the snapshot is not ready.
  useEffect(() => {
    if (!revealed || !showLeaderboard) return;
    let alive = true;
    (async () => {
      for (let i = 0; i < 4 && alive; i++) {
        try {
          const res = await fetch("/api/standing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questionId: q.id }) });
          if (res.ok) {
            const body = (await res.json()) as { standing?: MyStanding; hidden?: boolean };
            if (body.hidden) return;
            if (body.standing && alive) return setStanding(body.standing);
          }
        } catch {
          /* retry */
        }
        await new Promise((r) => setTimeout(r, 800 + Math.random() * 1200));
      }
    })();
    return () => {
      alive = false;
    };
  }, [revealed, showLeaderboard, q.id]);

  const total = reveal ? Object.values(reveal.counts).reduce((a, b) => a + b, 0) : 0;

  async function choose(optionId: string) {
    if (locked || over) return;
    setError("");
    setPendingId(optionId);
    try {
      const res = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionId: q.id, optionId }),
      });
      const body = (await res.json().catch(() => null)) as { ok: boolean; error?: string; code?: string } | null;
      if (res.ok && body?.ok) setChosen(optionId);
      else if (body?.code === "duplicate") setChosen(optionId); // already recorded server-side
      else setError(body?.error ?? "Could not send your answer.");
    } catch {
      setError("Network problem. Please try again.");
    } finally {
      setPendingId(null);
    }
  }

  const wasCorrect = reveal ? chosen === reveal.correctOptionId : false;
  const status = error ? (
    <span className="text-destructive">{error}</span>
  ) : reveal ? (
    chosen === null ? (
      "You didn't answer this one."
    ) : wasCorrect ? (
      <span className="font-semibold text-emerald-600 dark:text-emerald-400">Correct! +{reveal.points} points</span>
    ) : (
      <span className="font-semibold text-destructive">Not quite. No points this time.</span>
    )
  ) : paused ? (
    "The host paused the quiz. Hang tight…"
  ) : chosen ? (
    "Answer locked in. Waiting for the others…"
  ) : over ? (
    "Time's up!"
  ) : (
    "Pick one answer."
  );

  return (
    <Card className="space-y-6 p-6 sm:p-8">
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          Question {q.index + 1} of {q.total}
        </span>
        <span suppressHydrationWarning className={cn("inline-flex items-center gap-1.5 font-mono text-lg font-bold", left <= 5 && !over && !paused && "text-destructive")}>
          {paused ? <Pause className="size-5" /> : <Timer className="size-5" />} {reveal ? 0 : left}s
        </span>
      </div>
      <h1 className="text-2xl font-bold leading-snug">{q.text}</h1>
      <div className="grid gap-3">
        {q.options.map((o, i) => {
          const mine = chosen === o.id;
          const isCorrect = reveal?.correctOptionId === o.id;
          const isWrongPick = !!reveal && mine && !isCorrect;
          return (
            <button
              key={o.id}
              type="button"
              disabled={locked || over}
              onClick={() => choose(o.id)}
              aria-pressed={mine}
              className={cn(
                "flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left text-base font-medium transition",
                COLORS[i % COLORS.length],
                !locked && !over && "hover:brightness-110 active:scale-[0.99]",
                (locked || over) && !mine && !isCorrect && "opacity-50",
                mine && !reveal && "ring-2 ring-primary ring-offset-2 ring-offset-background",
                isCorrect && "border-emerald-500 bg-emerald-500/25 opacity-100 ring-2 ring-emerald-500 ring-offset-2 ring-offset-background",
                isWrongPick && "border-destructive ring-2 ring-destructive ring-offset-2 ring-offset-background",
                pendingId === o.id && "animate-pulse",
              )}
            >
              <span>{o.text}</span>
              <span className="flex shrink-0 items-center gap-2 text-sm">
                {reveal && total > 0 && <span className="text-muted-foreground">{reveal.counts[o.id] ?? 0}</span>}
                {isCorrect ? <CheckCircle2 className="size-5 text-emerald-600 dark:text-emerald-400" /> : isWrongPick ? <XCircle className="size-5 text-destructive" /> : mine ? <CheckCircle2 className="size-5 text-primary" /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <p role="status" className="min-h-5 text-center text-sm text-muted-foreground">
        {status}
      </p>
      {reveal?.explanation && (
        <div className="rounded-xl bg-muted p-4 text-sm">
          <p className="font-semibold">Explanation</p>
          <p className="mt-1 whitespace-pre-line text-muted-foreground">{reveal.explanation}</p>
        </div>
      )}
      {!reveal && showLeaderboard && previousLeaders.length > 0 && (
        <details className="border-t border-border pt-3 text-sm">
          <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">Current standings</summary>
          <div className="mt-3">
            <Leaderboard rows={previousLeaders.slice(0, 5)} />
          </div>
        </details>
      )}
      {reveal && showLeaderboard && (standing || reveal.leaders.length > 0) && (
        <div className="space-y-3 border-t border-border pt-4">
          {standing && (
            <p className="text-center text-sm">
              You are <span className="font-bold">#{standing.rank}</span> of {standing.players} with <span className="font-bold">{standing.score}</span> points
            </p>
          )}
          {reveal.leaders.length > 0 && <Leaderboard rows={reveal.leaders.slice(0, 5)} />}
        </div>
      )}
    </Card>
  );
}
