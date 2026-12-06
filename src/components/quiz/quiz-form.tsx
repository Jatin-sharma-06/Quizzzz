"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Field } from "@/components/ui/field";
import { DEFAULT_SETTINGS, quizSchema, type QuizInput } from "@/lib/validation/quiz";
import { createQuizAction, updateQuizAction } from "@/app/quizzes/actions";

export const QUIZ_DEFAULTS: QuizInput = {
  title: "",
  description: "",
  category: "general",
  difficulty: "medium",
  instructions: "",
  visibility: "private",
  settings: DEFAULT_SETTINGS,
};

export function QuizForm({ quizId, defaults = QUIZ_DEFAULTS }: { quizId?: string; defaults?: QuizInput }) {
  const router = useRouter();
  const { register, handleSubmit, formState } = useForm<QuizInput>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(quizSchema as any),
    defaultValues: defaults,
  });
  const { errors } = formState;

  async function onSubmit(values: QuizInput) {
    if (quizId) {
      const res = await updateQuizAction(quizId, values);
      if (!res.ok) return toast.error(res.error);
      toast.success("Quiz saved");
      router.refresh();
    } else {
      const res = await createQuizAction(values);
      if (!res.ok) return toast.error(res.error);
      toast.success("Quiz created. Now add questions.");
      router.replace(`/quizzes/${res.data.id}`); // Back must not return to the empty "new quiz" form (would create duplicates)
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <Field label="Title" error={errors.title?.message}>
        <Input {...register("title")} maxLength={120} />
      </Field>
      <Field label="Description" error={errors.description?.message}>
        <Textarea {...register("description")} maxLength={2000} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Category" error={errors.category?.message}>
          <Input {...register("category")} maxLength={60} />
        </Field>
        <Field label="Difficulty">
          <Select {...register("difficulty")}>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </Select>
        </Field>
        <Field label="Visibility">
          <Select {...register("visibility")}>
            <option value="private">Private</option>
            <option value="unlisted">Unlisted</option>
            <option value="public">Public</option>
          </Select>
        </Field>
      </div>
      <Field label="Instructions for players" error={errors.instructions?.message}>
        <Textarea {...register("instructions")} maxLength={4000} />
      </Field>

      <fieldset className="space-y-4 rounded-xl border border-border p-4">
        <legend className="px-2 text-sm font-semibold">Quiz rules</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Leaderboard shown" hint="When players can see rankings">
            <Select {...register("settings.leaderboard")}>
              <option value="during">During the quiz</option>
              <option value="after_question">After each question</option>
              <option value="end_only">Only at the end</option>
            </Select>
          </Field>
          <Field label="Max participants" error={errors.settings?.maxParticipants?.message}>
            <Input type="number" min={1} max={1000} {...register("settings.maxParticipants", { valueAsNumber: true })} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-[hsl(var(--primary))]" {...register("settings.showResults")} />
          Let participants see their results and rank at the end
        </label>
      </fieldset>

      <Button type="submit" disabled={formState.isSubmitting}>
        {formState.isSubmitting && <Loader2 className="size-4 animate-spin" />}
        {quizId ? "Save changes" : "Create quiz"}
      </Button>
    </form>
  );
}
