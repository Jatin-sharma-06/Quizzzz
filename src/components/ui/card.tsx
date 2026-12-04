import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-3xl border border-border/60 bg-card dark:border-border p-6 shadow-card transition-shadow hover:shadow-lg", className)} {...props} />;
}
