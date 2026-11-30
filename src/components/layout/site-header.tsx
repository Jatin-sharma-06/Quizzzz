import Link from "next/link";
import { LogOut, Menu, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/app/auth/actions";
import { ThemeToggle } from "./theme-toggle";

const HOST_HREF = "/quizzes?status=published";
const HOST_LOGIN_HREF = "/login?next=%2Fquizzes";

/** variant "player": slim header for people playing a quiz (no host buttons, just a way out). */
export function SiteHeader({ signedIn, variant = "default" }: { signedIn: boolean; variant?: "default" | "player" }) {
  const menuItem = "flex h-10 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-muted";
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Zap className="size-4" />
          </span>
          Quizzzz
        </Link>

        {variant === "player" ? (
          <nav className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="outline" size="sm">
              <Link href="/join">Leave quiz</Link>
            </Button>
          </nav>
        ) : (
          <nav className="flex items-center gap-2" aria-label="Main">
            <ThemeToggle />
            <Button asChild variant="outline" size="sm">
              <Link href="/join">Join quiz</Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
              <Link href={signedIn ? HOST_HREF : HOST_LOGIN_HREF}>Host quiz</Link>
            </Button>
            {signedIn ? (
              <>
                <Button asChild size="sm" className="hidden sm:inline-flex">
                  <Link href="/dashboard">Dashboard</Link>
                </Button>
                <form action={signOut} className="hidden sm:block">
                  <Button type="submit" variant="ghost" size="sm">
                    <LogOut className="size-4" />
                    Sign out
                  </Button>
                </form>
              </>
            ) : (
              <Button asChild size="sm" className="hidden sm:inline-flex">
                <Link href="/login">Host login</Link>
              </Button>
            )}

            {/* Phone menu (works without JavaScript) */}
            <details className="relative sm:hidden">
              <summary
                aria-label="Open menu"
                className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-xl border border-border bg-card [&::-webkit-details-marker]:hidden"
              >
                <Menu className="size-4" />
              </summary>
              <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-card p-2 shadow-xl">
                <Link href={signedIn ? HOST_HREF : HOST_LOGIN_HREF} className={menuItem}>
                  Host quiz
                </Link>
                {signedIn ? (
                  <>
                    <Link href="/dashboard" className={menuItem}>
                      Dashboard
                    </Link>
                    <Link href="/quizzes" className={menuItem}>
                      My quizzes
                    </Link>
                    <Link href="/sessions" className={menuItem}>
                      My sessions
                    </Link>
                    <form action={signOut}>
                      <button type="submit" className={menuItem}>
                        <LogOut className="size-4" /> Sign out
                      </button>
                    </form>
                  </>
                ) : (
                  <Link href="/login" className={menuItem}>
                    Host login
                  </Link>
                )}
              </div>
            </details>
          </nav>
        )}
      </div>
    </header>
  );
}
