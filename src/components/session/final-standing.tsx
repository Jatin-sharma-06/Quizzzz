"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, RotateCcw } from "lucide-react";
import { CelebrationIcon } from "@/components/layout/brand-icons";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Leaderboard } from "./leaderboard";
import type { FinalResults } from "@/lib/types/live";

/** Player's end screen: own result + top 10. Retries a few times because final ranks are computed just after the quiz ends. */
export function FinalStanding({ myName, showResults = true }: { myName: string; showResults?: boolean }) {
  const [data, setData] = useState<FinalResults | null>(null);
  const [hidden, setHidden] = useState(!showResults);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  function retry() {
    setFailed(false);
    setAttempt((n) => n + 1);
  }

  useEffect(() => {
    if (!showResults) return;
    let alive = true;
    (async () => {
      for (let i = 0; i < 5 && alive; i++) {
        try {
          const res = await fetch("/api/standing", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
          if (res.ok) {
            const body = (await res.json()) as { final?: FinalResults; hidden?: boolean };
            if (body.hidden) return alive && setHidden(true);
            if (body.final && (body.final.players > 0 || i === 4)) return alive && setData(body.final);
          }
        } catch {
          /* retry */
        }
        await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1500));
      }
      if (alive) setFailed(true);
    })();
    return () => {
      alive = false;
    };
  }, [showResults, attempt]);

  const me = data?.me;
  const inTop = !!me && !!data?.rows.some((r) => r.rank === me.rank && r.name === me.name);

  return (
    <Card className="space-y-5 p-6 text-center sm:p-8">
      <CelebrationIcon className="mx-auto size-10 text-primary" />
      <h1 className="text-2xl font-bold">That&apos;s the end of the quiz!</h1>
      {hidden ? (
        <p className="text-sm text-muted-foreground">Thanks for playing, {myName}. The host has kept final results private.</p>
      ) : me ? (
        <div className="rounded-2xl border border-primary/25 bg-primary/10 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">Your result · {myName}</p>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-card p-3 shadow-sm">
              <p className="text-xs text-muted-foreground">Rank</p>
              <p className="mt-1 font-mono text-xl font-bold sm:text-2xl">
                #{me.rank}
                <span className="text-xs font-normal text-muted-foreground">/{data?.players}</span>
              </p>
            </div>
            <div className="rounded-xl bg-card p-3 shadow-sm">
              <p className="text-xs text-muted-foreground">Points</p>
              <p className="mt-1 font-mono text-xl font-bold text-primary sm:text-2xl">{me.score}</p>
            </div>
            <div className="rounded-xl bg-card p-3 shadow-sm">
              <p className="text-xs text-muted-foreground">Correct</p>
              <p className="mt-1 font-mono text-xl font-bold text-success sm:text-2xl">{me.correct}</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {me.incorrect} wrong · {me.unanswered} skipped
          </p>
        </div>
      ) : failed ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">Thanks for playing, {myName}. Your results could not be loaded; ask the host for the final standings.</p>
          <Button type="button" variant="outline" size="sm" onClick={retry}>
            <RotateCcw className="size-4" /> Retry
          </Button>
        </div>
      ) : !data ? (
        <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Calculating final results…
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Thanks for playing, {myName}.</p>
      )}
      {data && (
        <div className="space-y-2 text-left">
          <h2 className="text-sm font-semibold">Top 10</h2>
          <Leaderboard rows={data.rows} highlightName={inTop ? myName : undefined} />
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2 pt-2">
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
