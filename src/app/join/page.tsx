import { getCurrentUser } from "@/server/auth/session";
import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";
import { JoinForm } from "@/components/session/join-form";

export const metadata = { title: "Join a quiz - Quizzzz" };

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ code?: string; removed?: string }> }) {
  const { code, removed } = await searchParams;
  const user = await getCurrentUser();
  const initial = (code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return (
    <>
      <SiteHeader signedIn={!!user} />
      <main className="mx-auto max-w-md px-4 py-16">
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-bold">Join a quiz</h1>
          <p className="mb-6 mt-2 text-sm text-muted-foreground">Enter the code shown by the host.</p>
          <JoinForm initialCode={initial} notice={removed ? "The host removed you from the quiz." : undefined} />
        </Card>
      </main>
    </>
  );
}
