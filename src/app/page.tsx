import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { KeyCodeIcon, MinutesIcon, TrophyIcon } from "@/components/layout/brand-icons";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/layout/site-header";
import { QuickJoinBar } from "@/components/session/quick-join-bar";
import { getCurrentUser } from "@/server/auth/session";

const steps = [
  {
    icon: MinutesIcon,
    step: "01",
    title: "Create in minutes",
    description: "Write questions, set time limits and point values, and preview the deck before going live.",
  },
  {
    icon: KeyCodeIcon,
    step: "02",
    title: "Share a 6-character code",
    description: "Players join from any phone or laptop with a single code — signed in or as a guest.",
  },
  {
    icon: TrophyIcon,
    step: "03",
    title: "Play live together",
    description: "Synchronized countdowns, instant answer reveals, and live standings after every round.",
  },
];

export default async function Home() {
  const user = await getCurrentUser();
  return (
    <>
      <SiteHeader signedIn={!!user} />
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
        <section className="mx-auto max-w-3xl text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl sm:leading-[1.08]">
            Run live quizzes that feel <span className="text-primary">instant</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-muted-foreground sm:text-lg">
            Create a quiz, share a 6-character code, and play together with synchronized rounds and live standings.
          </p>

          <div className="mt-8 space-y-4">
            <QuickJoinBar />
            <div className="flex items-center justify-center gap-3 text-sm text-muted-foreground">
              <span>Want to run one?</span>
              <Button asChild size="sm" variant="outline">
                <Link href={user ? "/dashboard" : "/signup"}>
                  {user ? "Open dashboard" : "Host a quiz"}
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          </div>
        </section>

        <section className="mt-20" aria-label="How it works">
          <div className="grid gap-4 md:grid-cols-3">
            {steps.map(({ icon: Icon, step, title, description }) => (
              <div key={step} className="rounded-2xl border border-border/80 bg-card p-6 shadow-card">
                <div className="flex items-center justify-between">
                  <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-muted-foreground">{step}</span>
                </div>
                <h2 className="mt-5 text-lg font-bold tracking-tight">{title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
