import Link from "next/link";
import { LogOut, Menu, User, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/app/auth/actions";
import { LeaveQuizButton } from "@/components/session/leave-quiz-button";
import { getCurrentProfile } from "@/server/auth/session";
import { ThemeToggle } from "./theme-toggle";

const HOST_HREF = "/quizzes?status=published";
const HOST_LOGIN_HREF = "/login?next=%2Fquizzes";

/** variant "player": slim header for people playing a quiz (no host buttons, just a way out). */
export async function SiteHeader({ signedIn, variant = "default" }: { signedIn: boolean; variant?: "default" | "player" }) {
  const menuItem = "flex h-10 w-full items-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-muted";
  const profile = signedIn && variant !== "player" ? await getCurrentProfile() : null;
  const userLabel = profile?.displayName || profile?.email || "Profile";
  const initial = userLabel.charAt(0).toUpperCase();
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-card/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
          <span className="grid size-8 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Zap className="size-4" />
          </span>
          Quizzzz
        </Link>

        {variant === "player" ? (
          <nav className="flex items-center gap-2">
            <ThemeToggle />
            <LeaveQuizButton />
          </nav>
        ) : (
          <nav className="flex items-center gap-1.5" aria-label="Main">
            <Button asChild variant="ghost" size="sm">
              <Link href="/join">Join quiz</Link>
            </Button>
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href={signedIn ? HOST_HREF : HOST_LOGIN_HREF}>Host quiz</Link>
            </Button>
            {signedIn && (
              <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                <Link href="/forms">Forms &amp; Polls</Link>
              </Button>
            )}
            {signedIn ? (
              <>
                <Button asChild size="sm" className="hidden sm:inline-flex">
                  <Link href="/dashboard">Dashboard</Link>
                </Button>
                <Link
                  href="/profile"
                  title={profile?.email || "Profile"}
                  className="hidden items-center gap-2 rounded-full border border-border bg-background/70 py-1 pl-1.5 pr-3 text-xs font-medium transition hover:bg-muted md:inline-flex"
                >
                  <span className="relative grid size-6 place-items-center rounded-full bg-primary/15 font-semibold text-primary">
                    {initial}
                    <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-success ring-2 ring-card" />
                  </span>
                  <span className="max-w-32 truncate">{userLabel}</span>
                </Link>
                <ThemeToggle />
                <form action={signOut} className="hidden sm:block">
                  <Button type="submit" variant="ghost" size="sm">
                    <LogOut className="size-3.5" />
                    Sign out
                  </Button>
                </form>
              </>
            ) : (
              <>
                <ThemeToggle />
                <Button asChild size="sm" className="hidden sm:inline-flex">
                  <Link href="/login">Sign in</Link>
                </Button>
              </>
            )}

            {/* Phone menu (works without JavaScript) */}
            <details className="relative sm:hidden">
              <summary
                aria-label="Open menu"
                className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-full border border-border bg-background [&::-webkit-details-marker]:hidden"
              >
                <Menu className="size-4" />
              </summary>
              <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-card p-2 shadow-xl">
                <Link href={signedIn ? HOST_HREF : HOST_LOGIN_HREF} className={menuItem}>
                  Host quiz
                </Link>
                {signedIn ? (
                  <>
                    <Link href="/profile" className={menuItem}>
                      <User className="size-4 shrink-0" />
                      <span className="truncate">{userLabel}</span>
                    </Link>
                    <Link href="/dashboard" className={menuItem}>
                      Dashboard
                    </Link>
                    <Link href="/quizzes" className={menuItem}>
                      My quizzes
                    </Link>
                    <Link href="/forms" className={menuItem}>
                      Forms &amp; Polls
                    </Link>
                    <Link href="/sessions" className={menuItem}>
                      My sessions
                    </Link>
                    <Link href="/history" className={menuItem}>
                      Quiz history
                    </Link>
                    <form action={signOut}>
                      <button type="submit" className={menuItem}>
                        <LogOut className="size-4" /> Sign out
                      </button>
                    </form>
                  </>
                ) : (
                  <Link href="/login" className={menuItem}>
                    Sign in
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
