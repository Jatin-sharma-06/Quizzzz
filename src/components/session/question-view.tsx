"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Pause, Timer, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useCountdown } from "@/lib/realtime/use-countdown";
import { Leaderboard } from "./leaderboard";
import type { Leader, MyStanding, QuestionPhase } from "@/lib/types/live";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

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
  const timePct = reveal ? 0 : Math.max(0, Math.min(100, (left / Math.max(1, q.timeLimitSeconds)) * 100));

  const choose = useCallback(
    async (optionId: string) => {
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
    },
    [locked, over, q.id],
  );

  useEffect(() => {
    if (locked || over) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const key = e.key.toUpperCase();
      const idx = /^[1-6]$/.test(key) ? Number(key) - 1 : LETTERS.indexOf(key);
      if (idx >= 0 && idx < q.options.length) {
        e.preventDefault();
        void choose(q.options[idx].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locked, over, q.options, choose]);

  const wasCorrect = reveal ? chosen === reveal.correctOptionId : false;
  const status = error ? (
    <span className="text-destructive">{error}</span>
  ) : reveal ? (
    chosen === null ? (
      "You didn't answer this one."
    ) : wasCorrect ? (
      <span className="font-semibold text-success">Correct! +{reveal.points} points</span>
    ) : (
      <span className="font-semibold text-destructive">Not quite. No points this time.</span>
    )
  ) : paused ? (
    "The host paused the quiz. Hang tight…"
  ) : pendingId ? (
    "Submitting answer…"
  ) : chosen ? (
    "Answer locked in. Waiting for the others…"
  ) : over ? (
    "Time's up!"
  ) : (
    "Pick one answer."
  );

  return (
    <Card className="overflow-hidden p-0">
      <div className="h-1.5 w-full bg-muted">
        <div
          className={cn(
            "h-full transition-[width] duration-500 ease-linear",
            left <= 5 && !over && !paused ? "bg-destructive" : "bg-primary",
          )}
          style={{ width: `${timePct}%` }}
        />
      </div>
      <div className="space-y-6 p-6 sm:p-8">
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span className="font-medium">
            Question {q.index + 1} of {q.total} · <span className="font-mono">{q.points} pts</span>
          </span>
          <span
            suppressHydrationWarning
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 font-mono text-sm font-bold text-foreground",
              left <= 5 && !over && !paused && "bg-destructive/15 text-destructive",
            )}
          >
            {paused ? <Pause className="size-4" /> : <Timer className="size-4" />} {reveal ? 0 : left}s
          </span>
        </div>
        <h1 className="text-2xl font-bold leading-snug tracking-tight">{q.text}</h1>
        <div className="grid gap-3">
          {q.options.map((o, i) => {
            const mine = chosen === o.id;
            const isCorrect = reveal?.correctOptionId === o.id;
            const isWrongPick = !!reveal && mine && !isCorrect;
            const count = reveal?.counts[o.id] ?? 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            const letter = LETTERS[i] ?? String(i + 1);
            return (
              <button
                key={o.id}
                type="button"
                disabled={locked || over}
                onClick={() => choose(o.id)}
                aria-pressed={mine}
                className={cn(
                  "group relative flex min-h-14 items-center justify-between gap-3 overflow-hidden rounded-xl border border-border bg-background/60 px-4 py-3 text-left text-base font-medium transition",
                  !locked && !over && "hover:border-primary/60 hover:bg-primary/5 active:scale-[0.99]",
                  (locked || over) && !mine && !isCorrect && "opacity-55",
                  mine && !reveal && "border-primary bg-primary/10 ring-2 ring-primary/25",
                  isCorrect && "border-success bg-success/10 opacity-100 ring-2 ring-success/25",
                  isWrongPick && "border-destructive bg-destructive/10 opacity-100 ring-2 ring-destructive/25",
                  pendingId === o.id && "animate-pulse",
                )}
              >
                {reveal && total > 0 && (
                  <span
                    aria-hidden
                    className={cn("absolute inset-y-0 left-0 transition-all duration-500", isCorrect ? "bg-success/15" : "bg-muted")}
                    style={{ width: `${pct}%` }}
                  />
                )}
                <span className="relative flex items-center gap-3">
                  <span
                    className={cn(
                      "grid size-7 shrink-0 place-items-center rounded-lg border border-border bg-card font-mono text-xs font-bold text-muted-foreground",
                      mine && !reveal && "border-primary bg-primary text-primary-foreground",
                      isCorrect && "border-success bg-success text-white",
                      isWrongPick && "border-destructive bg-destructive text-white",
                    )}
                  >
                    {letter}
                  </span>
                  <span>{o.text}</span>
                </span>
                <span className="relative flex shrink-0 items-center gap-2 font-mono text-xs font-semibold">
                  {reveal && total > 0 && (
                    <span className="text-muted-foreground">
                      {count} ({pct}%)
                    </span>
                  )}
                  {isCorrect ? (
                    <CheckCircle2 className="size-5 text-success" />
                  ) : isWrongPick ? (
                    <XCircle className="size-5 text-destructive" />
                  ) : mine ? (
                    <CheckCircle2 className="size-5 text-primary" />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
        <p role="status" className="min-h-5 rounded-xl bg-muted/60 px-4 py-2 text-center text-sm text-muted-foreground">
          {status}
        </p>
        {reveal?.explanation && (
          <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm">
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
      </div>
    </Card>
  );
}
