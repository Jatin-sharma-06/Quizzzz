import Link from "next/link";
import { SiteHeader } from "@/components/layout/site-header";

const TABS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/quizzes", label: "Quizzes" },
  { href: "/admin/audit", label: "Audit log" },
];

export function AdminShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader signedIn />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <nav className="flex flex-wrap gap-2 text-sm">
          {TABS.map((t) => (
            <Link key={t.href} href={t.href} className="rounded-full border border-border px-3 py-1 hover:border-primary">
              {t.label}
            </Link>
          ))}
        </nav>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {children}
      </main>
    </>
  );
}
