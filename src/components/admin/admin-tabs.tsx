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
              "rounded-full border px-3 py-1 transition",
              active ? "border-primary bg-primary font-semibold text-primary-foreground" : "border-border hover:border-primary",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
