import { getCurrentUser } from "@/server/auth/session";
import { Card } from "@/components/ui/card";
import { SiteHeader } from "@/components/layout/site-header";

export async function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <>
      <SiteHeader signedIn={!!user} />
      <main className="mx-auto max-w-md px-4 py-12 sm:py-16">
        <Card className="animate-fade-up space-y-6 p-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          </div>
          {children}
        </Card>
      </main>
    </>
  );
}
