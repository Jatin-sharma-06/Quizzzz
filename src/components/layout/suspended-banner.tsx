import { Card } from "@/components/ui/card";

/** Warning shown to suspended creators when they open host pages. */
export function SuspendedBanner({ className = "mt-6" }: { className?: string }) {
  return (
    <Card className={`${className} border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive`}>
      Your account is suspended. You can still view past quizzes and sessions, but creating, editing, or hosting quizzes is disabled.
    </Card>
  );
}
