"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Users, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSessionChannel } from "@/lib/realtime/use-session-channel";
import { QuestionView } from "./question-view";
import { FinalStanding } from "./final-standing";
import { ANSWER_GRACE_MS, type Leader, type LiveState, type QuestionPhase, type Reveal } from "@/lib/types/live";
import type { QuizSettings } from "@/lib/validation/quiz";

type Live = { phase: QuestionPhase; offset: number; myOptionId: string | null };

export function ParticipantLobby(props: {
  sessionId: string;
  myId: string;
  myName: string;
  quizTitle: string;
  instructions: string;
  initialStatus: string;
  initialCount: number;
  initialPhase: QuestionPhase | null;
  initialMyOptionId: string | null;
  leaderboardMode?: QuizSettings["leaderboard"];
  showResults?: boolean;
}) {
  const router = useRouter();
  const [count, setCount] = useState(props.initialCount);
  const [cancelled, setCancelled] = useState(props.initialStatus === "CANCELLED");
  const [ended, setEnded] = useState(props.initialStatus === "COMPLETED");
  const [prevLeaders, setPrevLeaders] = useState<Leader[]>([]);
  const leaderboardMode = props.leaderboardMode ?? "after_question";
  // offset = serverNow - clientNow at the moment a phase arrives (corrects wrong device clocks)
  const [live, setLive] = useState<Live | null>(
    props.initialPhase ? { phase: props.initialPhase, offset: props.initialPhase.serverNow - Date.now(), myOptionId: props.initialMyOptionId } : null,
  );

  const applyReveal = useCallback((reveal: Reveal) => {
    if (reveal.leaders.length > 0) setPrevLeaders(reveal.leaders);
    setLive((l) => (l && l.phase.question.id === reveal.questionId ? { ...l, phase: { ...l.phase, reveal } } : l));
  }, []);

  /** Pull the authoritative state (also closes an expired question server-side). Used as a fallback, never as the main path. */
  const sync = useCallback(async () => {
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      if (!res.ok) return;
      const state = (await res.json()) as LiveState;
      if (state.status === "COMPLETED") return setEnded(true);
      if (state.status === "CANCELLED") return setCancelled(true);
      if (state.phase) {
        if (state.phase.reveal?.leaders.length) setPrevLeaders(state.phase.reveal.leaders);
        setLive((l) => ({ phase: state.phase as QuestionPhase, offset: (state.phase as QuestionPhase).serverNow - Date.now(), myOptionId: state.myOptionId ?? (l?.phase.question.id === state.phase?.question.id ? (l?.myOptionId ?? null) : null) }));
      }
    } catch {
      /* offline: realtime reconnect will trigger another sync */
    }
  }, []);

  const joinedIdsRef = useRef(new Set<string>([props.myId]));
  const leftIdsRef = useRef(new Set<string>());

  const { connected } = useSessionChannel(
    props.sessionId,
    {
      participant_joined: (d: { id?: string }) => {
        if (!d?.id || joinedIdsRef.current.has(d.id)) return;
        joinedIdsRef.current.add(d.id);
        setCount((c) => c + 1);
      },
      participant_removed: (d: { participantId: string }) => {
        if (d.participantId === props.myId) router.replace("/join?removed=1");
        else if (!leftIdsRef.current.has(d.participantId)) {
          leftIdsRef.current.add(d.participantId);
          setCount((c) => Math.max(0, c - 1));
        }
      },
      participant_left: (d: { participantId: string }) => {
        if (d.participantId !== props.myId && !leftIdsRef.current.has(d.participantId)) {
          leftIdsRef.current.add(d.participantId);
          setCount((c) => Math.max(0, c - 1));
        }
      },
      session_cancelled: () => setCancelled(true),
      question_started: (phase: QuestionPhase) => setLive({ phase, offset: phase.serverNow - Date.now(), myOptionId: null }),
      question_closed: (d: { reveal: Reveal }) => applyReveal(d.reveal),
      session_paused: (d: { remainingMs: number }) => setLive((l) => (l ? { ...l, phase: { ...l.phase, pausedRemainingMs: d.remainingMs } } : l)),
      session_resumed: (phase: QuestionPhase) => setLive((l) => ({ phase, offset: phase.serverNow - Date.now(), myOptionId: l?.myOptionId ?? null })),
      session_ended: () => setEnded(true),
    },
    { enterPresence: true },
  );

  // Fallback 1: our timer ended but no reveal arrived (late/missing job). Jitter spreads 100 players' calls over ~2.5s.
  const phase = live?.phase;
  const offset = live?.offset ?? 0;
  useEffect(() => {
    if (!phase || phase.reveal || phase.pausedRemainingMs != null) return;
    const wait = Math.max(0, phase.deadline - (Date.now() + offset)) + ANSWER_GRACE_MS + 800 + Math.random() * 2500;
    const t = setTimeout(sync, wait);
    return () => clearTimeout(t);
  }, [phase, offset, sync]);

  // Fallback 2: sync on every connection (including the first), since a question event may have fired before subscribing.
  useEffect(() => {
    if (connected && !ended && !cancelled) void sync();
  }, [connected, ended, cancelled, sync]);

  // Fallback 3: poll /api/sync every 5-10s (jittered) while waiting in the lobby, after a reveal, or while Ably is disconnected.
  // Stops automatically once the quiz is ended/cancelled or the player leaves (unmount).
  const needsPolling = !ended && !cancelled && (!live || !!phase?.reveal || !connected);
  useEffect(() => {
    if (!needsPolling) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(async () => {
        if (!alive) return;
        await sync();
        if (alive) schedule();
      }, 5000 + Math.random() * 5000);
    };
    schedule();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [needsPolling, sync]);

  if (cancelled) {
    return (
      <Card className="p-8 text-center">
        <h1 className="text-xl font-bold">This quiz was cancelled</h1>
        <p className="mt-2 text-sm text-muted-foreground">The host ended the session before it started.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link href="/join">Join another quiz</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/">Home</Link>
          </Button>
        </div>
      </Card>
    );
  }

  if (ended) return <FinalStanding myName={props.myName} showResults={props.showResults ?? true} />;

  if (live) {
    return (
      <QuestionView
        key={live.phase.question.id}
        phase={live.phase}
        offset={live.offset}
        initialOptionId={live.myOptionId}
        showLeaderboard={leaderboardMode !== "end_only"}
        previousLeaders={leaderboardMode === "during" ? prevLeaders : []}
      />
    );
  }

  return (
    <Card className="space-y-6 p-8 text-center">
      <div>
        <p className="text-sm text-muted-foreground">You&apos;re in as</p>
        <p className="text-2xl font-bold">{props.myName}</p>
      </div>
      <div>
        <h1 className="text-xl font-semibold">{props.quizTitle}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Waiting for the host to start…</p>
      </div>
      {props.instructions && <p className="whitespace-pre-line rounded-xl bg-muted p-4 text-left text-sm">{props.instructions}</p>}
      <div className="flex items-center justify-center gap-4 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-4" /> {count} in lobby
        </span>
        <span className="inline-flex items-center gap-1.5">
          {connected ? <Wifi className="size-4 text-primary" /> : <WifiOff className="size-4" />}
          {connected ? "Connected" : "Connecting…"}
        </span>
      </div>
    </Card>
  );
}
