"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Eye, Play, Rocket, Undo2, Trash2 } from "lucide-react";
import { createSessionAction } from "@/app/sessions/actions";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { deleteQuizAction, duplicateQuizAction, setStatusAction } from "@/app/quizzes/actions";
import type { QuizStatus } from "@/lib/types/quiz";

export function QuizActions({ quizId, status }: { quizId: string; status: QuizStatus }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function setStatus(next: QuizStatus) {
    setBusy(true);
    const res = await setStatusAction(quizId, next);
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    toast.success(next === "published" ? "Quiz published" : "Moved back to draft");
    router.refresh();
  }

  async function host() {
    setBusy(true);
    const res = await createSessionAction(quizId);
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    router.push(`/sessions/${res.data.id}`);
  }

  async function duplicate() {
    setBusy(true);
    const res = await duplicateQuizAction(quizId);
    setBusy(false);
    if (!res.ok) return toast.error(res.error);
    toast.success("Quiz duplicated as a draft");
    router.push(`/quizzes/${res.data.id}`);
  }

  async function remove() {
    const res = await deleteQuizAction(quizId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Quiz deleted");
    router.replace("/quizzes"); // Back must not return to the deleted quiz
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline">
        <Link href={`/quizzes/${quizId}/preview`}>
          <Eye className="size-4" /> Preview
        </Link>
      </Button>
      <Button variant="outline" onClick={duplicate} disabled={busy}>
        <Copy className="size-4" /> Duplicate
      </Button>
      {status === "published" ? (
        <>
          <Button onClick={host} disabled={busy}>
            <Play className="size-4" /> Host live
          </Button>
          <Button variant="outline" onClick={() => setStatus("draft")} disabled={busy}>
            <Undo2 className="size-4" /> Unpublish
          </Button>
        </>
      ) : status === "archived" ? (
        <Button variant="outline" disabled>
          Archived by admin
        </Button>
      ) : (
        <Button onClick={() => setStatus("published")} disabled={busy}>
          <Rocket className="size-4" /> Publish
        </Button>
      )}
      <ConfirmButton
        variant="outline"
        disabled={busy}
        title="Delete this quiz?"
        description="The quiz, its questions, and ALL past sessions and results for it will be permanently deleted."
        onConfirm={remove}
      >
        <Trash2 className="size-4 text-destructive" /> Delete
      </ConfirmButton>
    </div>
  );
}
