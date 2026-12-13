import Link from "next/link";
import { Plus } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { SuspendedBanner } from "@/components/layout/suspended-banner";
import { BackLink } from "@/components/layout/back-link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HostLiveButton } from "@/components/quiz/host-live-button";
import { isSuspended, requireUser } from "@/server/auth/session";
import { listQuizzes } from "@/server/services/quiz-service";
import { cn } from "@/lib/utils";

export const metadata = { title: "My quizzes - Quizzzz" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "published", label: "Published" },
  { key: "draft", label: "Drafts" },
] as const;

export default async function QuizzesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const user = await requireUser();
  const { status } = await searchParams;
  const filter = status === "published" || status === "draft" ? status : "all";
  const [all, suspended] = await Promise.all([listQuizzes(user.id), isSuspended(user.id)]);
  const quizzes = filter === "all" ? all : all.filter((q) => q.status === filter);
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-6xl px-4 py-10">
        <BackLink href="/dashboard">Dashboard</BackLink>
        {suspended && <SuspendedBanner className="mt-4" />}
        <div className="mt-3 flex items-center justify-between gap-4">
          <h1 className="text-3xl font-bold tracking-tight">{filter === "published" ? "Choose a quiz to host" : "My quizzes"}</h1>
          <Button asChild>
            <Link href="/quizzes/new">
              <Plus className="size-4" /> New quiz
            </Link>
          </Button>
        </div>
        <nav aria-label="Filter quizzes" className="mt-5 flex gap-2 text-sm">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={f.key === "all" ? "/quizzes" : `/quizzes?status=${f.key}`}
              aria-current={filter === f.key ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1 transition",
                filter === f.key ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border hover:border-primary",
              )}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        {quizzes.length === 0 ? (
          <Card className="mt-8 text-center">
            <h2 className="font-semibold">{filter === "published" ? "No published quizzes yet" : "No quizzes here yet"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {filter === "published" ? "Open a quiz and press Publish before you can host it." : "Create your first quiz to get started."}
            </p>
          </Card>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {quizzes.map((q) => (
              <Card key={q.id} className="flex h-full flex-col transition hover:border-primary">
                <div className="flex items-center justify-between text-xs">
                  <span className="rounded-full bg-muted px-2.5 py-1 font-medium capitalize">{q.status}</span>
                  <span className="capitalize text-muted-foreground">{q.difficulty}</span>
                </div>
                <Link href={`/quizzes/${q.id}`} className="mt-3 block">
                  <h2 className="line-clamp-2 text-lg font-semibold hover:underline">{q.title}</h2>
                </Link>
                <p className="mt-1 text-sm text-muted-foreground">
                  {q.category} · {q.questionCount} question{q.questionCount === 1 ? "" : "s"}
                </p>
                <div className="mt-auto flex gap-2 pt-4">
                  {q.status === "published" && <HostLiveButton quizId={q.id} disabled={q.questionCount === 0} />}
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/quizzes/${q.id}`}>Open</Link>
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
