"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Inline 6-character code entry on the landing page; routes directly to /join. */
export function QuickJoinBar() {
  const router = useRouter();
  const [code, setCode] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    router.push(cleaned ? `/join?code=${cleaned}` : "/join");
  }

  return (
    <form
      onSubmit={submit}
      className="mx-auto flex w-full max-w-md items-center gap-2 rounded-2xl border border-border bg-card p-1.5 shadow-card focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40"
    >
      <Input
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
        maxLength={6}
        autoComplete="off"
        autoCapitalize="characters"
        aria-label="Quiz code"
        placeholder="Enter 6-char code"
        className="h-11 border-0 bg-transparent font-mono text-base font-semibold tracking-[0.18em] shadow-none placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus-visible:ring-0"
      />
      <Button type="submit" size="lg" className="shrink-0">
        Join quiz
        <ArrowRight className="size-4" />
      </Button>
    </form>
  );
}
