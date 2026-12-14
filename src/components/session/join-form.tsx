"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { joinAction } from "@/app/join/actions";

export function JoinForm({ initialCode = "", initialName = "", notice }: { initialCode?: string; initialName?: string; notice?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState(initialName);
  const [error, setError] = useState(notice ?? "");
  const [pending, start] = useTransition();
  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialCode) nameRef.current?.focus();
    else codeRef.current?.focus();
  }, [initialCode]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      const res = await joinAction({ code, name });
      if (!res.ok) return setError(res.error);
      router.replace(`/play/${res.code}`);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Quiz code">
        <Input
          ref={codeRef}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))}
          maxLength={6}
          autoComplete="off"
          autoCapitalize="characters"
          className="h-12 text-center font-mono text-2xl font-bold tracking-[0.3em]"
          placeholder="ABC123"
          required
        />
      </Field>
      <Field label="Your name" hint="Shown on the live leaderboard.">
        <Input
          ref={nameRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={30}
          autoComplete="nickname"
          placeholder="Enter your name"
          required
        />
      </Field>
      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Joining…" : "Join quiz"}
      </Button>
    </form>
  );
}
