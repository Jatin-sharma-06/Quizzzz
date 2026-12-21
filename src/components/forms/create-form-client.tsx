"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BarChart3, ClipboardList } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { createFormAction } from "@/app/forms/actions";
import type { FormKind } from "@/lib/validation/form";

export function CreateFormClient() {
  const router = useRouter();
  const [kind, setKind] = useState<FormKind>("poll");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [requireLogin, setRequireLogin] = useState(false);
  const [allowMultipleResponses, setAllowMultipleResponses] = useState(false);
  const [showResultsAfterSubmit, setShowResultsAfterSubmit] = useState(true);
  const [pending, start] = useTransition();

  function selectKind(next: FormKind) {
    setKind(next);
    setShowResultsAfterSubmit(next === "poll");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const res = await createFormAction({
        kind,
        title,
        description,
        requireLogin,
        allowMultipleResponses,
        showResultsAfterSubmit,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(kind === "poll" ? "Poll created" : "Form created");
      router.push(`/forms/${res.id}`);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            { id: "poll" as const, icon: BarChart3, title: "Quick Poll", desc: "Fast voting with live percentage bars after submission." },
            { id: "form" as const, icon: ClipboardList, title: "Survey / Form", desc: "Google-Forms-style questions, ratings, dropdowns, and text answers." },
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

      <Field label="Title">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={140}
          placeholder={kind === "poll" ? "Where should we host the team lunch?" : "Event feedback form"}
          required
        />
      </Field>

      <Field label="Description (optional)">
        <Textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
          placeholder="Add context or instructions for voters."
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

      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
        {pending ? "Creating…" : kind === "poll" ? "Create poll" : "Create form"}
      </Button>
    </form>
  );
}
