"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { FieldAggregation, FormWithFields } from "@/server/services/form-service";

export function PublicFormClient({
  form,
  signedIn,
  closed,
}: {
  form: FormWithFields;
  signedIn: boolean;
  closed: boolean;
}) {
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [results, setResults] = useState<FieldAggregation[] | null>(null);
  const [totalCount, setTotalCount] = useState(form.responseCount);

  if (closed) {
    return (
      <Card className="p-8 text-center">
        <h1 className="text-2xl font-bold">{form.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">This {form.kind} is closed and no longer accepting responses.</p>
        <Button asChild variant="outline" className="mt-6">
          <Link href="/">Back to Quizzzz</Link>
        </Button>
      </Card>
    );
  }

  if (form.requireLogin && !signedIn) {
    return (
      <Card className="p-8 text-center">
        <h1 className="text-2xl font-bold">{form.title}</h1>
        {form.description && <p className="mt-2 text-sm text-muted-foreground">{form.description}</p>}
        <p className="mt-4 text-sm text-muted-foreground">Sign in to submit your response.</p>
        <Button asChild className="mt-5">
          <Link href={`/login?next=${encodeURIComponent(`/f/${form.shareCode}`)}`}>Sign in to continue</Link>
        </Button>
      </Card>
    );
  }

  if (submitted) {
    return (
      <Card className="space-y-6 p-6 sm:p-8">
        <div className="text-center">
          <CheckCircle2 className="mx-auto size-11 text-success" />
          <h1 className="mt-3 text-2xl font-bold">Response recorded</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Thank you for submitting your response to <span className="font-medium text-foreground">{form.title}</span>.
          </p>
        </div>

        {results && results.length > 0 && (
          <div className="space-y-4 border-t border-border pt-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Live Results</h2>
              <span className="text-xs text-muted-foreground">{totalCount} total responses</span>
            </div>
            {results.map((agg) => (
              <div key={agg.fieldId} className="space-y-2 rounded-xl border border-border bg-background/50 p-4">
                <p className="text-sm font-semibold">{agg.label}</p>
                {agg.fieldType === "rating" ? (
                  <p className="flex items-center gap-1.5 text-sm">
                    <Star className="size-4 fill-amber-400 text-amber-400" />
                    <span className="font-bold">{agg.averageRating ?? "—"}</span> / 5 ({agg.totalAnswers} votes)
                  </p>
                ) : (
                  <div className="space-y-2">
                    {Object.entries(agg.counts).map(([opt, count]) => {
                      const pct = agg.totalAnswers > 0 ? Math.round((count / agg.totalAnswers) * 100) : 0;
                      return (
                        <div key={opt} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium">{opt}</span>
                            <span className="font-mono text-muted-foreground">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                            <div className="h-full rounded-full bg-primary transition-all duration-500" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {form.allowMultipleResponses && (
            <Button
              variant="outline"
              onClick={() => {
                setAnswers({});
                setSubmitted(false);
                setError("");
              }}
            >
              Submit another response
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link href="/">Back to Home</Link>
          </Button>
        </div>
      </Card>
    );
  }

  function setValue(fieldId: string, value: unknown) {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
  }

  function toggleMulti(fieldId: string, opt: string) {
    setAnswers((prev) => {
      const curr = Array.isArray(prev[fieldId]) ? (prev[fieldId] as string[]) : [];
      return {
        ...prev,
        [fieldId]: curr.includes(opt) ? curr.filter((x) => x !== opt) : [...curr, opt],
      };
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(`/api/forms/${form.shareCode}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        aggregations?: FieldAggregation[] | null;
        responseCount?: number;
      } | null;

      if (!res.ok || !body?.ok) {
        setError(body?.error ?? "Could not submit your response.");
        return;
      }
      if (typeof body.responseCount === "number") setTotalCount(body.responseCount);
      setResults(body.aggregations ?? null);
      setSubmitted(true);
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Card className="p-6 sm:p-8">
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-primary">
          {form.kind === "poll" ? "Poll" : "Form"} · {form.shareCode}
        </span>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{form.title}</h1>
        {form.description && <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{form.description}</p>}
      </Card>

      {form.fields.map((f, idx) => (
        <Card key={f.id} className="space-y-3 p-6">
          <div>
            <p id={`field-label-${f.id}`} className="font-semibold">
              <span className="mr-2 font-mono text-xs text-muted-foreground">{idx + 1}.</span>
              {f.label}
              {f.required && <span className="ml-1 text-destructive">*</span>}
            </p>
            {f.description && <p className="mt-1 text-xs text-muted-foreground">{f.description}</p>}
          </div>

          {f.fieldType === "single_choice" && (
            <div role="radiogroup" aria-labelledby={`field-label-${f.id}`} className="space-y-2">
              {f.options.map((opt) => {
                const selected = answers[f.id] === opt;
                return (
                  <label
                    key={opt}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition",
                      selected ? "border-primary bg-primary/10 ring-2 ring-primary/20" : "border-border bg-background/50 hover:border-primary/40",
                    )}
                  >
                    <input
                      type="radio"
                      name={f.id}
                      checked={selected}
                      onChange={() => setValue(f.id, opt)}
                      className="size-4 accent-primary"
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
            </div>
          )}

          {f.fieldType === "multiple_choice" && (
            <div role="group" aria-labelledby={`field-label-${f.id}`} className="space-y-2">
              {f.options.map((opt) => {
                const selected = Array.isArray(answers[f.id]) && (answers[f.id] as string[]).includes(opt);
                return (
                  <label
                    key={opt}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium transition",
                      selected ? "border-primary bg-primary/10 ring-2 ring-primary/20" : "border-border bg-background/50 hover:border-primary/40",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleMulti(f.id, opt)}
                      className="size-4 accent-primary"
                    />
                    <span>{opt}</span>
                  </label>
                );
              })}
            </div>
          )}

          {f.fieldType === "dropdown" && (
            <Select value={typeof answers[f.id] === "string" ? (answers[f.id] as string) : ""} onChange={(e) => setValue(f.id, e.target.value)}>
              <option value="">Select an option…</option>
              {f.options.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </Select>
          )}

          {f.fieldType === "short_text" && (
            <Input
              value={typeof answers[f.id] === "string" ? (answers[f.id] as string) : ""}
              onChange={(e) => setValue(f.id, e.target.value)}
              maxLength={300}
              placeholder="Your answer"
            />
          )}

          {f.fieldType === "long_text" && (
            <Textarea
              value={typeof answers[f.id] === "string" ? (answers[f.id] as string) : ""}
              onChange={(e) => setValue(f.id, e.target.value)}
              maxLength={2000}
              placeholder="Write your answer..."
            />
          )}

          {f.fieldType === "rating" && (
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((n) => {
                const selected = Number(answers[f.id]) === n;
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={selected}
                    aria-label={`${n} out of 5 stars`}
                    onClick={() => setValue(f.id, n)}
                    className={cn(
                      "flex h-11 min-w-12 items-center justify-center gap-1 rounded-xl border px-3 font-mono text-sm font-bold transition",
                      selected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/40",
                    )}
                  >
                    {n} <Star className={cn("size-3.5", selected ? "fill-current" : "text-amber-400")} />
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      ))}

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={submitting} className="w-full sm:w-auto">
          {submitting ? "Submitting…" : form.kind === "poll" ? "Submit vote" : "Submit response"}
        </Button>
      </div>
    </form>
  );
}
