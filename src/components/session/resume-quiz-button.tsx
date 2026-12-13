"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resumeParticipationAction } from "@/app/join/actions";

export function ResumeQuizButton({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Button
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await resumeParticipationAction(sessionId);
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          router.push(`/play/${res.code}`);
        })
      }
    >
      <Play className="size-4" /> {pending ? "Opening…" : "Resume"}
    </Button>
  );
}
