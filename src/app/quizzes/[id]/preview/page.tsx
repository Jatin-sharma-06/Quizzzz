import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { getQuizForEdit } from "@/server/services/quiz-service";
import { uuidSchema } from "@/lib/validation/quiz";

export default async function QuizPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  await requireUser();
  const quiz = await getQuizForEdit(id);
  if (!quiz) notFound();

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
        <Link href={`/quizzes/${quiz.id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" /> Back to editor
        </Link>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">Preview as a player sees it</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">{quiz.title}</h1>
          {quiz.description && <p className="mt-2 text-muted-foreground">{quiz.description}</p>}
        </div>
        {quiz.instructions && (
          <Card>
            <h2 className="font-semibold">Instructions</h2>
            <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{quiz.instructions}</p>
          </Card>
        )}
        {quiz.questions.length === 0 && <Card className="text-center text-sm text-muted-foreground">No questions to preview yet.</Card>}
        {quiz.questions.map((q, i) => (
          <Card key={q.id} className="space-y-4">
            <div className="flex justify-between text-xs font-semibold text-muted-foreground">
              <span>
                Question {i + 1} of {quiz.questions.length}
              </span>
              <span>
                {q.points} pts · {q.time_limit_seconds}s
              </span>
            </div>
            <p className="text-lg font-semibold">{q.question_text}</p>
            <ul className="grid gap-2">
              {q.options.map((o) => (
                <li key={o.id} className="rounded-xl border border-border px-4 py-3 text-sm">
                  {o.option_text}
                </li>
              ))}
            </ul>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium text-primary">Creator view: show answer</summary>
              <p className="mt-2">
                Correct: <strong>{q.options.find((o) => o.id === q.correctOptionId)?.option_text ?? "not set"}</strong>
              </p>
              {q.explanation && <p className="mt-1 text-muted-foreground">{q.explanation}</p>}
            </details>
          </Card>
        ))}
      </main>
    </>
  );
}
