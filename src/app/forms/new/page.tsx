import { BackLink } from "@/components/layout/back-link";
import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";
import { CreateFormClient } from "@/components/forms/create-form-client";
import { requireUser } from "@/server/auth/session";

export const metadata = { title: "New Form or Poll - Quizzzz" };

export default async function NewFormPage() {
  await requireUser();
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-10 sm:px-6">
        <BackLink href="/forms">Forms &amp; Polls</BackLink>
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight">Create a form or poll</h1>
          <p className="mb-6 mt-1 text-sm text-muted-foreground">Choose a quick voting poll or a multi-question survey form.</p>
          <CreateFormClient />
        </Card>
      </main>
    </>
  );
}
