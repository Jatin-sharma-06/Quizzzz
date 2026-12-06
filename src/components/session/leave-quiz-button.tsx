"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { leaveQuizAction } from "@/app/join/actions";

/** Header exit for players. Really leaves (frees the seat and name), then goes to the join page without leaving a way back into the quiz. */
export function LeaveQuizButton() {
  const router = useRouter();
  return (
    <ConfirmButton
      variant="outline"
      size="sm"
      confirmLabel="Leave quiz"
      title="Leave this quiz?"
      description="You will be taken out of the quiz. If it has already started you will not be able to rejoin."
      onConfirm={async () => {
        await leaveQuizAction();
        router.replace("/join");
        router.refresh();
      }}
    >
      <LogOut className="size-4" /> Leave quiz
    </ConfirmButton>
  );
}
