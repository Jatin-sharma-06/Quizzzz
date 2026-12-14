"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ChevronRight, Flag, Pause, Play, Square, Timer, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { cn } from "@/lib/utils";
import { Leaderboard } from "./leaderboard";
import { useCountdown } from "@/lib/realtime/use-countdown";
import {
  closeIfExpiredAction,
  closeQuestionAction,
  endSessionAction,
  getAnswerCountAction,
  nextQuestionAction,
  pauseSessionAction,
  resumeSessionAction,
} from "@/app/sessions/actions";
import { ANSWER_GRACE_MS, REVEAL_MS, type QuestionPhase, type Reveal } from "@/lib/types/live";

type Props = {
  sessionId: string;
  paused: boolean;
  phase: QuestionPhase;
  offset: number;
  playerCount: number;
  onPhase: (p: QuestionPhase) => void;
  onReveal: (r: Reveal) => void;
  onPause: (remainingMs: number) => void;
  onEnd: () => void;
};

/** Host control panel for the running question. State lives in HostLobby; realtime events and these actions both feed it. */
export function HostLive({ sessionId, paused, phase, offset, playerCount, onPhase, onReveal, onPause, onEnd }: Props) {
  const q = phase.question;
  const reveal = phase.reveal;
  const ticking = useCountdown(phase.deadline, offset);
  const left = paused ? Math.ceil((phase.pausedRemainingMs ?? 0) / 1000) : ticking;
  const [answered, setAnswered] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const isLast = q.index + 1 >= q.total;
  const open = !reveal && !paused;

  // Answer counter: polled every 2s while the question is open (cheap Redis read).
  useEffect(() => {
    setAnswered(0);
    if (reveal) return;
    let stop = false;
    const tick = async () => {
      const res = await getAnswerCountAction(sessionId, q.id);
      if (!stop && res.ok) setAnswered(res.data);
    };
    tick();
    const t = setInterval(tick, 2000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [sessionId, q.id, reveal]);

  // Fallback closer: if the server-side job is late (or absent, e.g. local dev) the host's browser closes the question.
  useEffect(() => {
    if (!open) return;
    const wait = Math.max(0, phase.deadline - (Date.now() + offset)) + ANSWER_GRACE_MS + 400;
    const t = setTimeout(async () => {
      const res = await closeIfExpiredAction(sessionId);
      if (res.ok && res.data) onReveal(res.data);
    }, wait);
    return () => clearTimeout(t);
  }, [open, phase.deadline, offset, sessionId, onReveal]);

  // Auto-advance: after the reveal, move on by itself (next question, or finish after the last one). Pausing stops it.
  const [nextIn, setNextIn] = useState(Math.ceil(REVEAL_MS / 1000));
  const advancing = !!reveal && !paused;
  useEffect(() => {
    if (!advancing) return;
    setNextIn(Math.ceil(REVEAL_MS / 1000));
    const idx = q.index;
    const last = isLast;
    const started = Date.now();
    const tick = setInterval(() => setNextIn(Math.max(0, Math.ceil((REVEAL_MS - (Date.now() - started)) / 1000))), 250);
    let cancelled = false;
    const t = setTimeout(async () => {
      if (cancelled || busyRef.current) return;
      if (last) {
        const res = await endSessionAction(sessionId);
        if (cancelled) return;
        if (res.ok) onEnd();
        else if (res.error !== "The quiz is not running.") toast.error(res.error);
        return;
      }
      const res = await nextQuestionAction(sessionId, idx);
      if (!cancelled && res.ok) onPhase(res.data);
    }, REVEAL_MS);
    return () => {
      cancelled = true;
      clearInterval(tick);
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [advancing, q.id]);

  async function run<T>(fn: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, apply: (d: T) => void) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      apply(res.data);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const total = reveal ? Object.values(reveal.counts).reduce((a, b) => a + b, 0) : 0;
  const timePct = reveal ? 0 : Math.max(0, Math.min(100, (left / Math.max(1, q.timeLimitSeconds)) * 100));
  const answeredCount = reveal ? total : answered;
  const answeredPct = playerCount > 0 ? Math.min(100, Math.round((answeredCount / playerCount) * 100)) : 0;

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden p-0">
        <div className="h-1.5 w-full bg-muted">
          <div
            className={cn(
              "h-full transition-[width] duration-500 ease-linear",
              left <= 5 && open ? "bg-destructive" : "bg-primary",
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
                left <= 5 && open && "bg-destructive/15 text-destructive",
              )}
            >
              {paused ? <Pause className="size-4" /> : <Timer className="size-4" />} {reveal ? 0 : left}s
            </span>
          </div>
          <h1 className="text-2xl font-bold leading-snug tracking-tight">{q.text}</h1>
          <ol className="grid gap-2">
            {q.options.map((o, i) => {
              const correct = reveal?.correctOptionId === o.id;
              const n = reveal?.counts[o.id] ?? 0;
              const pct = total ? Math.round((n / total) * 100) : 0;
              return (
                <li key={o.id} className={cn("relative overflow-hidden rounded-xl border px-4 py-3 text-sm", correct ? "border-success bg-success/10" : "border-border bg-background/50")}>
                  {reveal && <span aria-hidden className={cn("absolute inset-y-0 left-0 transition-all duration-500", correct ? "bg-success/15" : "bg-muted")} style={{ width: `${pct}%` }} />}
                  <span className="relative flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2.5 font-medium">
                      <span className={cn("grid size-6 shrink-0 place-items-center rounded-md border border-border bg-card font-mono text-xs font-bold text-muted-foreground", correct && "border-success bg-success text-white")}>
                        {String.fromCharCode(65 + i)}
                      </span>
                      {o.text}
                    </span>
                    {reveal && (
                      <span className="flex shrink-0 items-center gap-2 font-mono text-xs font-semibold">
                        {correct && <CheckCircle2 className="size-4 text-success" />}
                        {n} ({pct}%)
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
          <div className="space-y-2 rounded-xl bg-muted/70 px-4 py-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 font-medium">
                <Users className="size-4 text-primary" /> {answeredCount} of {playerCount} answered
              </span>
              <span className="text-muted-foreground">{paused ? "Paused" : reveal ? "Question closed" : left <= 0 ? "Closing…" : "Question open"}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-background">
              <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${answeredPct}%` }} />
            </div>
          </div>
          {reveal?.explanation && (
            <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm">
              <p className="font-semibold">Explanation</p>
              <p className="mt-1 whitespace-pre-line text-muted-foreground">{reveal.explanation}</p>
            </div>
          )}
        </div>
      </Card>

      {reveal && (
        <Card className="space-y-3 p-6">
          <h2 className="text-lg font-semibold">Leaderboard</h2>
          {reveal.leaders.length > 0 ? (
            <>
              <Leaderboard rows={reveal.leaders} />
              {reveal.players > reveal.leaders.length && <p className="text-center text-xs text-muted-foreground">Top {reveal.leaders.length} of {reveal.players} players</p>}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Leaderboard is set to end-only for this quiz.</p>
          )}
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ConfirmButton
          variant="outline"
          disabled={busy}
          confirmLabel="End quiz"
          title="End the quiz now?"
          description="Scores so far become the final results. Remaining questions will not be asked."
          onConfirm={() => run(() => endSessionAction(sessionId), () => onEnd())}
        >
          <Square className="size-4" /> End quiz
        </ConfirmButton>

        <div className="flex flex-wrap gap-2">
          {paused ? (
            <Button disabled={busy} onClick={() => run(() => resumeSessionAction(sessionId), onPhase)}>
              <Play className="size-4" /> Resume
            </Button>
          ) : reveal ? (
            isLast ? (
              <Button
                disabled={busy}
                onClick={() => run(() => endSessionAction(sessionId), () => onEnd())}
              >
                <Flag className="size-4" /> Finish now ({nextIn}s)
              </Button>
            ) : (
              <>
                <Button variant="outline" disabled={busy} onClick={() => run(() => pauseSessionAction(sessionId), (d) => onPause(d.remainingMs))}>
                  <Pause className="size-4" /> Pause
                </Button>
                <Button disabled={busy} onClick={() => run(() => nextQuestionAction(sessionId, q.index), onPhase)}>
                  Next now ({nextIn}s) <ChevronRight className="size-4" />
                </Button>
              </>
            )
          ) : (
            <>
              <Button variant="outline" disabled={busy} onClick={() => run(() => pauseSessionAction(sessionId), (d) => onPause(d.remainingMs))}>
                <Pause className="size-4" /> Pause
              </Button>
              <Button disabled={busy} onClick={() => run(() => closeQuestionAction(sessionId), onReveal)}>
                Close question now
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
