import Link from "next/link";
import { ShieldCheck, Timer, Trophy, Radio } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SiteHeader } from "@/components/layout/site-header";
import { getCurrentUser } from "@/server/auth/session";

const features = [
  { icon: Radio, title: "Truly live", text: "Questions reach every player at once over realtime channels." },
  { icon: Timer, title: "Server-timed", text: "Deadlines and response times come from the server, never the browser." },
  { icon: Trophy, title: "Fair ranking", text: "Score, then correct answers, then total time. Exact ties share a rank." },
  { icon: ShieldCheck, title: "Answers stay secret", text: "Correct answers never leave the server while a question is open." },
];

export default async function Home() {
  const user = await getCurrentUser();
  return (
    <>
      <SiteHeader signedIn={!!user} />
      <main>
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_50%_0%,hsl(var(--primary)/0.22),transparent)]" />
          <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:py-28">
            <h1 className="animate-fade-up text-4xl font-extrabold tracking-tight sm:text-6xl">
              Run live quizzes that feel{" "}
              <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">instant</span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
              Create a quiz, share a code, and crown a winner with fair server-side scoring.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link href="/join">Join with a code</Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/signup">Host a quiz</Link>
              </Button>
            </div>
          </div>
        </section>
        <section className="mx-auto grid max-w-6xl gap-4 px-4 pb-24 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, text }) => (
            <Card key={title}>
              <Icon className="size-6 text-primary" />
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </Card>
          ))}
        </section>
      </main>
    </>
  );
}
