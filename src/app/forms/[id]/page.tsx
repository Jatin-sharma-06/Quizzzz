import { notFound } from "next/navigation";
import { BackLink } from "@/components/layout/back-link";
import { SiteHeader } from "@/components/layout/site-header";
import { FormBuilder } from "@/components/forms/form-builder";
import { publicEnv } from "@/lib/env";
import { uuidSchema } from "@/lib/validation/quiz";
import { requireUser } from "@/server/auth/session";
import { resolveAppOrigin } from "@/server/http";
import { getOwnedForm } from "@/server/services/form-service";

export const metadata = { title: "Edit Form - Quizzzz" };

export default async function EditFormPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const user = await requireUser();
  const form = await getOwnedForm(id, user.id);
  if (!form) notFound();

  const origin = resolveAppOrigin(publicEnv.NEXT_PUBLIC_APP_URL);
  const shareUrl = `${origin}/f/${form.shareCode}`;

  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-10 sm:px-6">
        <BackLink href="/forms">Forms &amp; Polls</BackLink>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{form.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Edit questions, configure voting rules, and share the link.</p>
        </div>
        <FormBuilder form={form} shareUrl={shareUrl} />
      </main>
    </>
  );
}
