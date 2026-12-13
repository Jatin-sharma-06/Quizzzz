"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, UserMinus, Users, Wifi, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { useSessionChannel } from "@/lib/realtime/use-session-channel";
import { cancelSessionAction, listParticipantsAction, removeParticipantAction, startSessionAction } from "@/app/sessions/actions";
import { HostLive } from "./host-live";
import { HostResults } from "./host-results";
import type { QuestionPhase, Reveal } from "@/lib/types/live";
import type { HostSessionView } from "@/server/services/session-service";

type Person = HostSessionView["participants"][number];

export function HostLobby({ session, joinUrl, initialPhase }: { session: HostSessionView; joinUrl: string; initialPhase: QuestionPhase | null }) {
  const router = useRouter();
  const [people, setPeople] = useState<Person[]>(session.participants);
  const [status, setStatus] = useState(session.status);
  const [starting, setStarting] = useState(false);
  const [live, setLive] = useState<{ phase: QuestionPhase; offset: number } | null>(
    initialPhase ? { phase: initialPhase, offset: initialPhase.serverNow - Date.now() } : null,
  );

  const applyPhase = (p: QuestionPhase) => setLive({ phase: p, offset: p.serverNow - Date.now() });
  const applyReveal = (r: Reveal) => setLive((l) => (l && l.phase.question.id === r.questionId ? { ...l, phase: { ...l.phase, reveal: r } } : l));
  const applyPause = (ms: number) => {
    setStatus((st) => (st === "LIVE" ? "PAUSED" : st));
    setLive((l) => (l ? { ...l, phase: { ...l.phase, pausedRemainingMs: ms } } : l));
  };
  const applyResume = (p: QuestionPhase) => {
    setStatus("LIVE");
    applyPhase(p);
  };

  const { connected, online } = useSessionChannel(session.id, {
    question_started: (p: QuestionPhase) => {
      setStatus("LIVE");
      applyPhase(p);
    },
    question_closed: (d: { reveal: Reveal }) => applyReveal(d.reveal),
    session_paused: (d: { remainingMs: number }) => applyPause(d.remainingMs),
    session_resumed: (p: QuestionPhase) => applyResume(p),
    session_cancelled: () => setStatus("CANCELLED"),
    session_ended: () => setStatus("COMPLETED"),
    participant_joined: (d: { id: string; displayName: string }) =>
      setPeople((list) => (list.some((p) => p.id === d.id) ? list : [...list, { id: d.id, displayName: d.displayName, joinedAt: new Date().toISOString() }])),
    participant_removed: (d: { participantId: string }) => setPeople((list) => list.filter((p) => p.id !== d.participantId)),
    participant_left: (d: { participantId: string }) => setPeople((list) => list.filter((p) => p.id !== d.participantId)),
  });

  // Realtime events can be missed (page loaded before the connection was ready, brief disconnects), so the database list
  // is pulled once the connection is up (in lobby or live) and every 8s while the lobby is open. Realtime stays the fast path.
  useEffect(() => {
    if (status !== "WAITING" && status !== "LIVE" && status !== "PAUSED") return;
    let alive = true;
    const pull = async () => {
      const res = await listParticipantsAction(session.id);
      if (alive && res.ok) setPeople(res.data);
    };
    if (connected) pull();
    if (status !== "WAITING") {
      return () => {
        alive = false;
      };
    }
    const t = setInterval(pull, 8000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [status, connected, session.id]);

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied`);
    } catch {
      toast.error("Could not copy");
    }
  };

  async function remove(id: string) {
    const res = await removeParticipantAction(session.id, id);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setPeople((list) => list.filter((p) => p.id !== id));
  }

  async function cancel() {
    const res = await cancelSessionAction(session.id);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setStatus("CANCELLED");
    toast.success("Session cancelled");
    router.replace(`/quizzes/${session.quizId}`); // Back must not return to a cancelled session
  }

  async function start() {
    setStarting(true);
    const res = await startSessionAction(session.id);
    setStarting(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setStatus("LIVE");
    setLive({ phase: res.data, offset: res.data.serverNow - Date.now() });
  }

  const waiting = status === "WAITING";

  if ((status === "LIVE" || status === "PAUSED") && live) {
    return (
      <HostLive
        sessionId={session.id}
        paused={status === "PAUSED"}
        phase={live.phase}
        offset={live.offset}
        playerCount={people.length}
        onPhase={(p) => (status === "PAUSED" ? applyResume(p) : applyPhase(p))}
        onReveal={applyReveal}
        onPause={applyPause}
        onEnd={() => setStatus("COMPLETED")}
      />
    );
  }

  if (status === "COMPLETED") return <HostResults sessionId={session.id} />;

  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-8 text-center">
        <p className="text-sm text-muted-foreground">{session.quizTitle}</p>
        <div>
          <p className="text-sm font-medium">Join code</p>
          <p className="mt-1 font-mono text-6xl font-bold tracking-[0.25em]" aria-label={`Join code ${session.joinCode.split("").join(" ")}`}>
            {session.joinCode}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => copy(session.joinCode, "Code")}>
            <Copy className="size-4" /> Copy code
          </Button>
          <Button variant="outline" size="sm" onClick={() => copy(joinUrl, "Join link")}>
            <Copy className="size-4" /> Copy join link
          </Button>
        </div>
        {!waiting && <p className="text-sm font-medium text-destructive">This session is {status.toLowerCase()}.</p>}
      </Card>

      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 text-lg font-semibold">
            <Users className="size-5" /> Players ({people.length}/{session.maxParticipants})
          </h2>
          <span className="inline-flex items-center gap-3 text-sm text-muted-foreground">
            <span>{online} online</span>
            <span className="inline-flex items-center gap-1.5">
              {connected ? <Wifi className="size-4 text-primary" /> : <WifiOff className="size-4" />}
              {connected ? "Live" : "Connecting…"}
            </span>
          </span>
        </div>

        {people.length === 0 ? (
          <p className="rounded-xl bg-muted p-6 text-center text-sm text-muted-foreground">Waiting for players to join…</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {people.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm">
                <span className="truncate font-medium">{p.displayName}</span>
                {waiting && (
                  <ConfirmButton
                    variant="ghost"
                    size="sm"
                    confirmLabel="Remove"
                    title={`Remove ${p.displayName}?`}
                    description="They will be sent back to the join page."
                    onConfirm={() => remove(p.id)}
                  >
                    <UserMinus className="size-4" />
                    <span className="sr-only">Remove {p.displayName}</span>
                  </ConfirmButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {waiting && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ConfirmButton
            variant="outline"
            confirmLabel="Cancel session"
            title="Cancel this session?"
            description="Everyone in the lobby will be told the quiz was cancelled."
            onConfirm={cancel}
          >
            Cancel session
          </ConfirmButton>
          <div className="text-right">
            <Button onClick={start} disabled={starting || people.length < 1}>
              {starting ? "Starting…" : "Start quiz"}
            </Button>
            {people.length < 1 && <p className="mt-1 text-xs text-muted-foreground">Waiting for at least one player.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
