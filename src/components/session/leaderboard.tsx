import { CrownIcon } from "@/components/layout/brand-icons";
import { cn } from "@/lib/utils";
import type { FinalRow, Leader } from "@/lib/types/live";

type Row = Leader & Partial<Pick<FinalRow, "incorrect" | "unanswered" | "totalTimeMs">>;

const medal = (rank: number) => (rank === 1 ? "text-amber-500" : rank === 2 ? "text-slate-400" : rank === 3 ? "text-orange-600" : "text-muted-foreground");

/** Ranked list. Players with identical results share a rank. `highlightName` marks the viewer's own row. */
export function Leaderboard({ rows, highlightName, detailed = false }: { rows: Row[]; highlightName?: string; detailed?: boolean }) {
  if (!rows.length) return <p className="rounded-xl bg-muted p-4 text-center text-sm text-muted-foreground">No scores yet.</p>;
  return (
    <ol className="space-y-1.5">
      {rows.map((r, i) => (
        <li
          key={`${r.rank}-${r.name}-${i}`}
          className={cn("flex items-center gap-3 rounded-xl border border-border px-3 py-2 text-sm", r.name === highlightName && "border-primary bg-primary/10")}
        >
          <span className={cn("flex w-8 shrink-0 items-center justify-center font-mono font-bold", medal(r.rank))}>
            {r.rank === 1 ? <CrownIcon className="size-5" /> : `#${r.rank}`}
          </span>
          <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
          {detailed && (
            <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
              {r.correct} correct · {r.incorrect ?? 0} wrong · {r.unanswered ?? 0} skipped
              {r.totalTimeMs != null ? ` · ${(r.totalTimeMs / 1000).toFixed(1)}s` : ""}
            </span>
          )}
          <span className="shrink-0 font-mono font-semibold">{r.score}</span>
        </li>
      ))}
    </ol>
  );
}
