import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/layout/site-header";
import { PublicFormClient } from "@/components/forms/public-form-client";
import { shareCodeSchema } from "@/lib/validation/form";
import { getCurrentUser } from "@/server/auth/session";
import { getPublicFormByCode, isFormExpired } from "@/server/services/form-service";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code: rawCode } = await params;
  const parsed = shareCodeSchema.safeParse(rawCode);
  if (!parsed.success) return { title: "Form not found - Quizzzz" };
  const form = await getPublicFormByCode(parsed.data);
  if (!form) return { title: "Form not found - Quizzzz" };
  return {
    title: `${form.title} - Quizzzz`,
    description: form.description || `Submit your ${form.kind === "poll" ? "vote" : "response"} on Quizzzz.`,
  };
}

export default async function PublicFormPage({ params }: { params: Promise<{ code: string }> }) {
  const { code: rawCode } = await params;
  const parsed = shareCodeSchema.safeParse(rawCode);
  if (!parsed.success) notFound();

  const [form, user] = await Promise.all([getPublicFormByCode(parsed.data), getCurrentUser()]);
  if (!form) notFound();

  const closed = form.status !== "open" || isFormExpired(form);

  return (
    <>
      <SiteHeader signedIn={!!user} />
      <main className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <PublicFormClient form={form} signedIn={!!user} closed={closed} />
      </main>
    </>
  );
}
