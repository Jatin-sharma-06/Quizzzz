"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { TrophyIcon } from "@/components/layout/brand-icons";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getFinalResultsAction, getQuestionStatsAction } from "@/app/sessions/actions";
import type { QuestionStat } from "@/server/services/export-service";
import { Leaderboard } from "./leaderboard";
import type { FinalResults } from "@/lib/types/live";

/** Final ranking for the host (everyone). Loads on mount; retries once because results are computed right after the quiz ends. */
export function HostResults({ sessionId }: { sessionId: string }) {
  const [data, setData] = useState<FinalResults | null>(null);
  const [error, setError] = useState("");
  const [stats, setStats] = useState<QuestionStat[]>([]);

  useEffect(() => {
    getQuestionStatsAction(sessionId).then((r) => r.ok && setStats(r.data));
  }, [sessionId]);

  async function load() {
    setError("");
    const res = await getFinalResultsAction(sessionId);
    if (res.ok) setData(res.data);
    else setError(res.error);
  }

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await getFinalResultsAction(sessionId);
      if (!alive) return;
      if (res.ok && res.data.players === 0) {
        await new Promise((r) => setTimeout(r, 1500)); // results may still be computing
        const again = await getFinalResultsAction(sessionId);
        if (alive && again.ok) return setData(again.data);
      }
      if (!alive) return;
      if (res.ok) setData(res.data);
      else setError(res.error);
    })();
    return () => {
      alive = false;
    };
  }, [sessionId]);

  return (
    <Card className="space-y-5 p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="inline-flex items-center gap-2 text-2xl font-bold">
          <TrophyIcon className="size-6 text-amber-500" /> Final results
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {data && <span className="text-sm text-muted-foreground">{data.players} players</span>}
          <a href={`/api/sessions/${sessionId}/export?format=csv`} download>
            <Button variant="outline" size="sm" type="button"><Download className="size-4" /> CSV</Button>
          </a>
          <a href={`/api/sessions/${sessionId}/export?format=xlsx`} download>
            <Button variant="outline" size="sm" type="button"><Download className="size-4" /> Excel</Button>
          </a>
        </div>
      </div>
      {error ? (
        <div className="space-y-3 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="outline" size="sm" onClick={load}>
            Try again
          </Button>
        </div>
      ) : !data ? (
        <p className="text-center text-sm text-muted-foreground">Loading results…</p>
      ) : (
        <Leaderboard rows={data.rows} detailed />
      )}
      {stats.length > 0 && (
        <div className="space-y-2 border-t border-border pt-5">
          <h2 className="text-lg font-semibold">Questions</h2>
          <ul className="space-y-1.5">
            {stats.map((q) => {
              const pct = q.answered ? Math.round((q.correct / q.answered) * 100) : 0;
              return (
                <li key={q.n} className="relative overflow-hidden rounded-xl border border-border px-3 py-2 text-sm">
                  <span aria-hidden className="absolute inset-y-0 left-0 bg-emerald-500/15" style={{ width: `${pct}%` }} />
                  <span className="relative flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate">
                      <span className="mr-2 font-mono text-muted-foreground">{q.n}</span>
                      {q.text}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {q.correct}/{q.answered} correct ({pct}%)
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}
