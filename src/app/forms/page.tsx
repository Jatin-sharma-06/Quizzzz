import Link from "next/link";
import { BarChart3, ClipboardList, ExternalLink, Plus } from "lucide-react";
import { SiteHeader } from "@/components/layout/site-header";
import { BackLink } from "@/components/layout/back-link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/server/auth/session";
import { listMyForms } from "@/server/services/form-service";

export const metadata = { title: "Forms & Polls - Quizzzz" };

const STATUS_BADGE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground",
  open: "bg-success/15 text-success",
  closed: "bg-destructive/15 text-destructive",
};

export default async function FormsListPage() {
  const user = await requireUser();
  const forms = await listMyForms(user.id);

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
        <BackLink href="/dashboard">Dashboard</BackLink>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Forms &amp; Polls</h1>
            <p className="mt-1 text-sm text-muted-foreground">Create voting polls and Google-Forms-style surveys, then share a link or code.</p>
          </div>
          <Button asChild>
            <Link href="/forms/new">
              <Plus className="size-4" /> New form or poll
            </Link>
          </Button>
        </div>

        {forms.length === 0 ? (
          <Card className="p-10 text-center">
            <BarChart3 className="mx-auto size-10 text-primary" />
            <h2 className="mt-4 text-lg font-bold">No forms or polls yet</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              Launch a quick voting poll or build a multi-question survey to collect feedback.
            </p>
            <Button asChild className="mt-5">
              <Link href="/forms/new">Create your first form</Link>
            </Button>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {forms.map((f) => {
              const Icon = f.kind === "poll" ? BarChart3 : ClipboardList;
              return (
                <Card key={f.id} className="flex flex-col justify-between gap-4 p-5">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <h2 className="truncate font-bold">{f.title}</h2>
                          <p className="font-mono text-xs text-muted-foreground">Code: {f.shareCode}</p>
                        </div>
                      </div>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_BADGE[f.status] ?? STATUS_BADGE.draft}`}>
                        {f.status}
                      </span>
                    </div>
                    {f.description && <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{f.description}</p>}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <span className="text-xs font-medium text-muted-foreground">
                      {f.responseCount} {f.responseCount === 1 ? "response" : "responses"}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {f.status === "open" && (
                        <Button asChild variant="ghost" size="sm">
                          <Link href={`/f/${f.shareCode}`} target="_blank">
                            <ExternalLink className="size-3.5" /> Open
                          </Link>
                        </Button>
                      )}
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/forms/${f.id}/results`}>Results</Link>
                      </Button>
                      <Button asChild size="sm">
                        <Link href={`/forms/${f.id}`}>Edit</Link>
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
