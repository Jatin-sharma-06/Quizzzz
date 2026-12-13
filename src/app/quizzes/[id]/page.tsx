import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Lock } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";
import { QuizForm } from "@/components/quiz/quiz-form";
import { QuestionForm } from "@/components/quiz/question-form";
import { QuestionList } from "@/components/quiz/question-list";
import { QuizActions } from "@/components/quiz/quiz-actions";
import { requireUser } from "@/server/auth/session";
import { getQuizForEdit } from "@/server/services/quiz-service";
import { parseSettings, uuidSchema } from "@/lib/validation/quiz";

export default async function QuizEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  await requireUser();
  const quiz = await getQuizForEdit(id); // RLS: returns null unless the caller owns it (or is admin)
  if (!quiz) notFound();

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-3xl space-y-10 px-4 py-10">
        <div>
          <Link href="/quizzes" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" /> All quizzes
          </Link>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">{quiz.title}</h1>
              <p className="mt-1 text-sm capitalize text-muted-foreground">{quiz.status}</p>
            </div>
            <QuizActions quizId={quiz.id} status={quiz.status} />
          </div>
        </div>

        <section aria-labelledby="details">
          <h2 id="details" className="mb-3 text-xl font-semibold">Details and rules</h2>
          <Card className="p-6 sm:p-8">
            <QuizForm
              quizId={quiz.id}
              defaults={{
                title: quiz.title,
                description: quiz.description,
                category: quiz.category,
                difficulty: quiz.difficulty,
                instructions: quiz.instructions,
                visibility: quiz.visibility,
                settings: parseSettings(quiz.settings),
              }}
            />
          </Card>
        </section>

        <section aria-labelledby="questions" className="space-y-4">
          <h2 id="questions" className="text-xl font-semibold">Questions ({quiz.questions.length})</h2>
          {quiz.hasSessions && (
            <Card className="flex items-start gap-3 border-primary/40 bg-primary/5 p-4 text-sm">
              <Lock className="mt-0.5 size-4 shrink-0 text-primary" />
              This quiz has already been hosted, so its questions are locked to protect recorded results. Use Duplicate above to make an editable copy.
            </Card>
          )}
          <QuestionList quizId={quiz.id} questions={quiz.questions} locked={quiz.hasSessions} />
          {!quiz.hasSessions && (
            <Card className="p-6">
              <h3 className="mb-4 font-semibold">Add a question</h3>
              <QuestionForm quizId={quiz.id} />
            </Card>
          )}
        </section>
      </main>
    </>
  );
}
