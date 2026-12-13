"use client";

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

  async function setStatus(next: QuizStatus) {
    const res = await setStatusAction(quizId, next);
    if (!res.ok) return toast.error(res.error);
    toast.success(next === "published" ? "Quiz published" : "Moved back to draft");
    router.refresh();
  }

  async function host() {
    const res = await createSessionAction(quizId);
    if (!res.ok) return toast.error(res.error);
    router.push(`/sessions/${res.data.id}`);
  }

  async function duplicate() {
    const res = await duplicateQuizAction(quizId);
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
      <Button variant="outline" onClick={duplicate}>
        <Copy className="size-4" /> Duplicate
      </Button>
      {status === "published" ? (
        <>
          <Button onClick={host}>
            <Play className="size-4" /> Host live
          </Button>
          <Button variant="outline" onClick={() => setStatus("draft")}>
            <Undo2 className="size-4" /> Unpublish
          </Button>
        </>
      ) : (
        <Button onClick={() => setStatus("published")}>
          <Rocket className="size-4" /> Publish
        </Button>
      )}
      <ConfirmButton
        variant="outline"
        title="Delete this quiz?"
        description="The quiz, its questions, and ALL past sessions and results for it will be permanently deleted."
        onConfirm={remove}
      >
        <Trash2 className="size-4 text-destructive" /> Delete
      </ConfirmButton>
    </div>
  );
}
