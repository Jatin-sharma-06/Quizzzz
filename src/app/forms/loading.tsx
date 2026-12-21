import { SiteHeader } from "@/components/layout/site-header";
import { Card } from "@/components/ui/card";

export default function FormsLoading() {
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
        <div className="h-5 w-28 animate-pulse rounded-lg bg-muted" />
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-8 w-48 animate-pulse rounded-xl bg-muted" />
            <div className="h-4 w-72 animate-pulse rounded-lg bg-muted" />
          </div>
          <div className="h-10 w-36 animate-pulse rounded-full bg-muted" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Card key={i} className="h-40 animate-pulse bg-card/70 p-5" />
          ))}
        </div>
      </main>
    </>
  );
}
