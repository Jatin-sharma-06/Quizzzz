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
  const menuItem = "flex h-10 w-full items-center gap-2 rounded-full px-3 text-sm font-medium hover:bg-muted";
  const profile = signedIn && variant !== "player" ? await getCurrentProfile() : null;
  const userLabel = profile?.displayName || profile?.email || "Profile";
  return (
    <header className="sticky top-0 z-40 bg-background/80 px-3 py-2 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 rounded-full border border-border/60 bg-card py-0 pl-4 pr-2 shadow-card">
        <Link href="/" className="flex items-center gap-2 text-lg font-bold">
          <span className="grid size-8 place-items-center rounded-full bg-primary text-primary-foreground">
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
                <Button asChild variant="outline" size="sm" className="hidden md:inline-flex" title={profile?.email || "Profile"}>
                  <Link href="/profile">
                    <User className="size-4" />
                    <span className="max-w-36 truncate">{userLabel}</span>
                  </Link>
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
                <Link href="/login">Sign in</Link>
              </Button>
            )}

            {/* Phone menu (works without JavaScript) */}
            <details className="relative sm:hidden">
              <summary
                aria-label="Open menu"
                className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-full border border-border bg-card [&::-webkit-details-marker]:hidden"
              >
                <Menu className="size-4" />
              </summary>
              <div className="absolute right-0 mt-2 w-56 rounded-3xl border border-border bg-card p-2 shadow-xl">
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
