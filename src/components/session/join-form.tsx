"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          maxLength={6}
          autoComplete="off"
          autoCapitalize="characters"
          className="text-center font-mono text-2xl tracking-[0.3em]"
          placeholder="ABC123"
          required
        />
      </Field>
      <Field label="Your name" hint="This is shown on the leaderboard.">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} autoComplete="nickname" required />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Joining…" : "Join quiz"}
      </Button>
    </form>
  );
}
