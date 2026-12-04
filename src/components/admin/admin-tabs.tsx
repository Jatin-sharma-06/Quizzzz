"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/mymamji", label: "Overview" },
  { href: "/mymamji/users", label: "Users" },
  { href: "/mymamji/quizzes", label: "Quizzes" },
  { href: "/mymamji/audit", label: "Audit log" },
];

export function AdminTabs() {
  const path = usePathname();
  return (
    <nav aria-label="Admin sections" className="flex flex-wrap gap-2 text-sm">
      {TABS.map((t) => {
        const active = t.href === "/mymamji" ? path === "/mymamji" : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-full px-4 py-1.5 font-medium transition",
              active ? "bg-ink text-ink-foreground shadow-md" : "text-muted-foreground hover:bg-card hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
