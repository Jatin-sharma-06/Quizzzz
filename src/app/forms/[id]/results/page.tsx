import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, ExternalLink, Star } from "lucide-react";
import { BackLink } from "@/components/layout/back-link";
import { StarBadgeIcon } from "@/components/layout/brand-icons";
import { SiteHeader } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { uuidSchema } from "@/lib/validation/quiz";
import { requireUser } from "@/server/auth/session";
import { getFormResults } from "@/server/services/form-service";

export const metadata = { title: "Form Results - Quizzzz" };

export default async function FormResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const user = await requireUser();
  const results = await getFormResults(id, user.id);
  if (!results) notFound();

  const { form, aggregations, responses } = results;

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
        <BackLink href={`/forms/${form.id}`}>Back to editor</BackLink>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{form.title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {form.responseCount} {form.responseCount === 1 ? "response" : "responses"} · Code{" "}
              <span className="font-mono font-semibold text-foreground">{form.shareCode}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {form.status === "open" && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/f/${form.shareCode}`} target="_blank">
                  <ExternalLink className="size-3.5" /> Open form
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <a href={`/api/forms/${form.id}/export?format=csv`}>
                <Download className="size-3.5" /> CSV
              </a>
            </Button>
            <Button asChild size="sm">
              <a href={`/api/forms/${form.id}/export?format=xlsx`}>
                <Download className="size-3.5" /> Excel
              </a>
            </Button>
          </div>
        </div>

        <div className="space-y-4">
          {aggregations.map((agg, idx) => (
            <Card key={agg.fieldId} className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs text-muted-foreground">Q{idx + 1}</p>
                  <h2 className="text-lg font-bold">{agg.label}</h2>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                  {agg.totalAnswers} answers
                </span>
              </div>

              {(agg.fieldType === "single_choice" || agg.fieldType === "multiple_choice" || agg.fieldType === "dropdown") && (
                <div className="space-y-2.5">
                  {Object.entries(agg.counts).map(([opt, count]) => {
                    const pct = agg.totalAnswers > 0 ? Math.round((count / agg.totalAnswers) * 100) : 0;
                    return (
                      <div key={opt} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium">{opt}</span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {agg.fieldType === "rating" && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-2xl font-bold">
                    <Star className="size-6 fill-amber-400 text-amber-400" />
                    <span>{agg.averageRating ?? "—"}</span>
                    <span className="text-sm font-normal text-muted-foreground">/ 5 average</span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map((r) => {
                      const c = agg.counts[String(r)] ?? 0;
                      return (
                        <div key={r} className="rounded-xl border border-border bg-background/60 p-2.5 text-center">
                          <p className="inline-flex items-center justify-center gap-1 font-mono text-xs text-muted-foreground">
                            {r}
                            <StarBadgeIcon className="size-3 text-amber-400" />
                          </p>
                          <p className="mt-0.5 text-lg font-bold">{c}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {(agg.fieldType === "short_text" || agg.fieldType === "long_text") &&
                (agg.textSamples.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No text responses yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {agg.textSamples.map((txt, i) => (
                      <li key={i} className="rounded-xl border border-border bg-background/60 px-4 py-2.5 text-sm">
                        {txt}
                      </li>
                    ))}
                  </ul>
                ))}
            </Card>
          ))}
        </div>

        {responses.length > 0 && (
          <Card className="overflow-x-auto p-6">
            <h2 className="mb-4 text-lg font-bold">Recent responses ({responses.length})</h2>
            <table className="w-full min-w-[520px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="py-2 pr-4 font-medium">Submitted</th>
                  {form.fields.slice(0, 4).map((f) => (
                    <th key={f.id} className="py-2 pr-4 font-medium">
                      {f.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {responses.slice(0, 50).map((r) => (
                  <tr key={r.id} className="border-b border-border/50 last:border-0">
                    <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs text-muted-foreground">
                      {new Date(r.submittedAt).toLocaleString()}
                    </td>
                    {form.fields.slice(0, 4).map((f) => {
                      const val = r.answers[f.id];
                      const text = Array.isArray(val) ? val.join(", ") : val != null ? String(val) : "—";
                      return (
                        <td key={f.id} className="max-w-[200px] truncate py-2.5 pr-4">
                          {text}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </main>
    </>
  );
}
