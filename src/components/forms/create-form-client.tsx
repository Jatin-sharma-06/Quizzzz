"use client";

import { useState, useTransition } from "react";
import { AlertCircle, BarChart3, ClipboardList, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { createFormAction } from "@/app/forms/actions";
import type { FormKind } from "@/lib/validation/form";

export function CreateFormClient() {
  const [kind, setKind] = useState<FormKind>("poll");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [requireLogin, setRequireLogin] = useState(false);
  const [allowMultipleResponses, setAllowMultipleResponses] = useState(false);
  const [showResultsAfterSubmit, setShowResultsAfterSubmit] = useState(true);
  const [error, setError] = useState("");
  const [redirecting, setRedirecting] = useState(false);
  const [pending, start] = useTransition();

  function selectKind(next: FormKind) {
    setKind(next);
    setShowResultsAfterSubmit(next === "poll");
    setError("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const cleanedOptions = options.map((o) => o.trim()).filter(Boolean);
    if (kind === "poll" && cleanedOptions.length < 2) {
      setError("Add at least 2 poll options.");
      return;
    }
    if (kind === "poll" && new Set(cleanedOptions.map((o) => o.toLowerCase())).size !== cleanedOptions.length) {
      setError("Poll options must be unique.");
      return;
    }

    start(async () => {
      const res = await createFormAction({
        kind,
        title,
        description,
        options: kind === "poll" ? cleanedOptions : undefined,
        requireLogin,
        allowMultipleResponses,
        showResultsAfterSubmit,
      });
      if (!res.ok) {
        setError(res.error);
        toast.error(res.error);
        return;
      }
      toast.success(kind === "poll" ? "Poll created" : "Form created");
      setRedirecting(true);
      window.location.assign(`/forms/${res.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            { id: "poll" as const, icon: BarChart3, title: "Quick Poll", desc: "Fast voting with options and live percentage bars." },
            {
              id: "form" as const,
              icon: ClipboardList,
              title: "Survey / Form",
              desc: "Radio buttons, checkboxes, picklists, ratings, and rich long-text answers.",
            },
          ] as const
        ).map(({ id, icon: Icon, title: label, desc }) => (
          <button
            key={id}
            type="button"
            onClick={() => selectKind(id)}
            className={cn(
              "rounded-2xl border p-4 text-left transition",
              kind === id ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "border-border bg-card hover:border-primary/40",
            )}
          >
            <span className={cn("grid size-9 place-items-center rounded-xl", kind === id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
              <Icon className="size-4" />
            </span>
            <p className="mt-3 font-bold">{label}</p>
            <p className="mt-1 text-xs text-muted-foreground">{desc}</p>
          </button>
        ))}
      </div>

      <Field label={kind === "poll" ? "Poll question" : "Form title"}>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={140}
          placeholder={kind === "poll" ? "Where should we host the team lunch?" : "Event feedback form"}
          required
        />
      </Field>

      {kind === "poll" && (
        <div className="space-y-2.5 rounded-2xl border border-border bg-background/50 p-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Poll options</p>
            <span className="text-xs text-muted-foreground">Min 2 · Max 20</span>
          </div>
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <Input
                value={opt}
                onChange={(e) => {
                  const next = [...options];
                  next[idx] = e.target.value;
                  setOptions(next);
                }}
                placeholder={`Option ${idx + 1}`}
                maxLength={160}
                required
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={options.length <= 2}
                onClick={() => setOptions((list) => list.filter((_, i) => i !== idx))}
                aria-label={`Remove option ${idx + 1}`}
              >
                <Trash2 className="size-4 text-muted-foreground" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={options.length >= 20}
            onClick={() => setOptions((list) => [...list, ""])}
          >
            <Plus className="size-3.5" /> Add option
          </Button>
        </div>
      )}

      <Field label="Description (optional)">
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
          placeholder="Add context, links, or instructions for voters."
        />
      </Field>

      <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-4 text-sm">
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="font-medium">Show results after voting</span>
            <span className="block text-xs text-muted-foreground">Display aggregated vote bars to respondents right after submitting.</span>
          </span>
          <input
            type="checkbox"
            checked={showResultsAfterSubmit}
            onChange={(e) => setShowResultsAfterSubmit(e.target.checked)}
            className="size-4 accent-primary"
          />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="font-medium">Require sign-in</span>
            <span className="block text-xs text-muted-foreground">Restrict responses to signed-in Quizzzz accounts.</span>
          </span>
          <input type="checkbox" checked={requireLogin} onChange={(e) => setRequireLogin(e.target.checked)} className="size-4 accent-primary" />
        </label>
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className="font-medium">Allow multiple responses</span>
            <span className="block text-xs text-muted-foreground">Let the same person submit more than once.</span>
          </span>
          <input
            type="checkbox"
            checked={allowMultipleResponses}
            onChange={(e) => setAllowMultipleResponses(e.target.checked)}
            className="size-4 accent-primary"
          />
        </label>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending || redirecting}>
        {redirecting ? "Opening editor…" : pending ? "Creating…" : kind === "poll" ? "Create poll" : "Create form"}
      </Button>
    </form>
  );
}
