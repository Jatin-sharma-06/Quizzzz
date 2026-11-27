import Link from "next/link";
import { Plus } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { listQuizzes } from "@/server/services/quiz-service";

export const metadata = { title: "My quizzes - Quizzzz" };

export default async function QuizzesPage() {
  const user = await requireUser();
  const quizzes = await listQuizzes(user.id);
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-3xl font-bold tracking-tight">My quizzes</h1>
          <Button asChild>
            <Link href="/quizzes/new">
              <Plus className="size-4" /> New quiz
            </Link>
          </Button>
        </div>
        {quizzes.length === 0 ? (
          <Card className="mt-8 text-center">
            <h2 className="font-semibold">No quizzes yet</h2>
            <p className="mt-1 text-sm text-muted-foreground">Create your first quiz to get started.</p>
          </Card>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {quizzes.map((q) => (
              <Link key={q.id} href={`/quizzes/${q.id}`} className="group">
                <Card className="h-full transition group-hover:border-primary">
                  <div className="flex items-center justify-between text-xs">
                    <span className="rounded-full bg-muted px-2.5 py-1 font-medium capitalize">{q.status}</span>
                    <span className="capitalize text-muted-foreground">{q.difficulty}</span>
                  </div>
                  <h2 className="mt-3 line-clamp-2 text-lg font-semibold">{q.title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {q.category} · {q.questionCount} question{q.questionCount === 1 ? "" : "s"}
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
