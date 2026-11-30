import Link from "next/link";
import { SiteHeader } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/server/auth/session";

export const metadata = { title: "Page not found - Quizzzz" };

export default async function NotFound() {
  const user = await getCurrentUser();
  return (
    <>
      <SiteHeader signedIn={!!user} />
      <main className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-sm font-semibold text-primary">404</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Page not found</h1>
        <p className="mt-2 text-muted-foreground">The page may have been moved or deleted, or you may not have access to it.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button asChild>
            <Link href={user ? "/dashboard" : "/"}>{user ? "Go to dashboard" : "Go home"}</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/join">Join a quiz</Link>
          </Button>
        </div>
      </main>
    </>
  );
}
