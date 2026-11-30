import { SiteHeader } from "@/components/layout/site-header";
import { BackLink } from "@/components/layout/back-link";
import { AdminTabs } from "./admin-tabs";

export function AdminShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <BackLink href="/dashboard">Dashboard</BackLink>
        <AdminTabs />
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {children}
      </main>
    </>
  );
}
