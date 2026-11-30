import { SiteHeader } from "@/components/layout/site-header";
import { BackLink } from "@/components/layout/back-link";
import { Card } from "@/components/ui/card";
import { QuizForm } from "@/components/quiz/quiz-form";
import { requireUser } from "@/server/auth/session";

export const metadata = { title: "New quiz - Quizzzz" };

export default async function NewQuizPage() {
  await requireUser();
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-2xl px-4 py-10">
        <BackLink href="/quizzes">My quizzes</BackLink>
        <h1 className="mb-6 mt-3 text-3xl font-bold tracking-tight">Create a quiz</h1>
        <Card className="p-6 sm:p-8">
          <QuizForm />
        </Card>
      </main>
    </>
  );
}
