"use client";

import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { adjustCorrectIndexOnRemove, questionFormSchema, type QuestionFormValues } from "@/lib/validation/quiz";
import { saveQuestionAction } from "@/app/quizzes/actions";

export const EMPTY_QUESTION: QuestionFormValues = {
  questionText: "",
  points: 100,
  timeLimitSeconds: 20,
  explanation: "",
  options: [{ text: "" }, { text: "" }, { text: "" }, { text: "" }],
  correctIndex: 0,
};

type Props = { quizId: string; questionId?: string; defaults?: QuestionFormValues; onDone?: () => void };

export function QuestionForm({ quizId, questionId, defaults = EMPTY_QUESTION, onDone }: Props) {
  const router = useRouter();
  const { register, control, handleSubmit, reset, watch, setValue, formState } = useForm<QuestionFormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(questionFormSchema as any),
    defaultValues: defaults,
  });
  const { fields, append, remove } = useFieldArray({ control, name: "options" });
  const { errors } = formState;
  const correct = watch("correctIndex");

  async function onSubmit(values: QuestionFormValues) {
    const res = await saveQuestionAction(quizId, questionId ?? null, {
      ...values,
      options: values.options.map((o) => o.text),
    });
    if (!res.ok) return toast.error(res.error);
    toast.success(questionId ? "Question updated" : "Question added");
    if (!questionId) reset(EMPTY_QUESTION);
    router.refresh();
    onDone?.();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="Question" error={errors.questionText?.message}>
        <Textarea {...register("questionText")} maxLength={1000} className="min-h-20" />
      </Field>

      <div className="space-y-2">
        <p className="text-sm font-medium">Options (select the correct one)</p>
        {fields.map((f, i) => (
          <div key={f.id} className="flex items-center gap-2">
            <input
              type="radio"
              value={i}
              aria-label={`Mark option ${i + 1} as correct`}
              checked={Number(correct) === i}
              onChange={() => setValue("correctIndex", i, { shouldDirty: true, shouldValidate: true })}
              className="size-4 accent-[hsl(var(--primary))]"
            />
            <Input placeholder={`Option ${i + 1}`} maxLength={300} {...register(`options.${i}.text` as const)} />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Remove option ${i + 1}`}
              disabled={fields.length <= 2}
              onClick={() => {
                const nextCorrect = adjustCorrectIndexOnRemove(Number(correct), i);
                remove(i);
                setValue("correctIndex", nextCorrect, { shouldDirty: true, shouldValidate: nextCorrect < 0 });
              }}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        {errors.options?.message && <p role="alert" className="text-xs text-destructive">{errors.options.message}</p>}
        {errors.options?.root?.message && <p role="alert" className="text-xs text-destructive">{errors.options.root.message}</p>}
        {errors.correctIndex?.message && <p role="alert" className="text-xs text-destructive">{errors.correctIndex.message}</p>}
        {fields.some((_, i) => errors.options?.[i]?.text) && (
          <p role="alert" className="text-xs text-destructive">Option text cannot be empty.</p>
        )}
        {fields.length < 6 && (
          <Button type="button" variant="outline" size="sm" onClick={() => append({ text: "" })}>
            <Plus className="size-4" /> Add option
          </Button>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Points" error={errors.points?.message}>
          <Input type="number" min={0} {...register("points", { valueAsNumber: true })} />
        </Field>
        <Field label="Time limit (seconds)" error={errors.timeLimitSeconds?.message}>
          <Input type="number" min={5} max={600} {...register("timeLimitSeconds", { valueAsNumber: true })} />
        </Field>
      </div>
      <Field label="Explanation (optional, shown after the question closes)" error={errors.explanation?.message}>
        <Textarea {...register("explanation")} maxLength={1000} className="min-h-16" />
      </Field>

      <div className="flex gap-2">
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting && <Loader2 className="size-4 animate-spin" />}
          {questionId ? "Save question" : "Add question"}
        </Button>
        {onDone && (
          <Button type="button" variant="outline" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
