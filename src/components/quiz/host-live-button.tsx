"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Play } from "lucide-react";
import { createSessionAction } from "@/app/sessions/actions";
import { Button } from "@/components/ui/button";

export function HostLiveButton({ quizId, disabled }: { quizId: string; disabled?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function host() {
    setBusy(true);
    const res = await createSessionAction(quizId);
    if (!res.ok) {
      setBusy(false);
      return toast.error(res.error);
    }
    router.push(`/sessions/${res.data.id}`);
  }
  return (
    <Button size="sm" onClick={host} disabled={busy || disabled}>
      <Play className="size-4" /> {busy ? "Opening..." : "Host live"}
    </Button>
  );
}
