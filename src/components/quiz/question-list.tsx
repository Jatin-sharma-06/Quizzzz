"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Check, Lock, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { QuestionForm } from "@/components/quiz/question-form";
import { deleteQuestionAction, reorderQuestionsAction } from "@/app/quizzes/actions";
import type { EditableQuestion } from "@/lib/types/quiz";

export function QuestionList({ quizId, questions, locked }: { quizId: string; questions: EditableQuestion[]; locked: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function move(index: number, dir: -1 | 1) {
    const ids = questions.map((q) => q.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    startTransition(async () => {
      const res = await reorderQuestionsAction(quizId, ids);
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  }

  async function remove(id: string) {
    const res = await deleteQuestionAction(quizId, id);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Question deleted");
    router.refresh();
  }

  if (questions.length === 0)
    return (
      <Card className="text-center">
        <p className="font-semibold">No questions yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Add your first question below.</p>
      </Card>
    );

  return (
    <ol className="space-y-3">
      {questions.map((q, i) => (
        <li key={q.id}>
          <Card className="space-y-3 p-5">
            {editing === q.id ? (
              <QuestionForm
                quizId={quizId}
                questionId={q.id}
                onDone={() => setEditing(null)}
                defaults={{
                  questionText: q.question_text,
                  points: q.points,
                  timeLimitSeconds: q.time_limit_seconds,
                  explanation: q.explanation ?? "",
                  options: q.options.map((o) => ({ text: o.option_text })),
                  correctIndex: Math.max(0, q.options.findIndex((o) => o.id === q.correctOptionId)),
                }}
              />
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground">
                      Q{i + 1} · {q.points} pts · {q.time_limit_seconds}s
                    </p>
                    <p className="mt-1 font-medium">{q.question_text}</p>
                  </div>
                  {!locked && (
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" size="sm" aria-label="Move up" disabled={pending || i === 0} onClick={() => move(i, -1)}>
                        <ArrowUp className="size-4" />
                      </Button>
                      <Button variant="ghost" size="sm" aria-label="Move down" disabled={pending || i === questions.length - 1} onClick={() => move(i, 1)}>
                        <ArrowDown className="size-4" />
                      </Button>
                      <Button variant="ghost" size="sm" aria-label="Edit question" onClick={() => setEditing(q.id)}>
                        <Pencil className="size-4" />
                      </Button>
                      <ConfirmButton
                        variant="ghost"
                        size="sm"
                        title="Delete this question?"
                        description="This cannot be undone."
                        onConfirm={() => remove(q.id)}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </ConfirmButton>
                    </div>
                  )}
                  {locked && <Lock className="size-4 text-muted-foreground" aria-label="Locked" />}
                </div>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((o) => (
                    <li
                      key={o.id}
                      className={
                        "flex items-center gap-2 rounded-lg border px-3 py-2 text-sm " +
                        (o.id === q.correctOptionId ? "border-primary bg-primary/10 font-medium" : "border-border")
                      }
                    >
                      {o.id === q.correctOptionId && <Check className="size-4 text-primary" />}
                      {o.option_text}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </li>
      ))}
    </ol>
  );
}
