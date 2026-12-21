import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/dashboard", "/quizzes", "/sessions", "/forms", "/profile", "/history", "/mymamji"];

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(p + "/"));
  const isPlay = path.startsWith("/play/");

  // Participant-only pages (/play/*) use the qz_p cookie, never Supabase Auth.
  if (isPlay) {
    const res = NextResponse.next({ request });
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  let response = NextResponse.next({ request });
  const hasAuthCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  let user = null;
  if (isProtected || hasAuthCookie) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://localhost:54321",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "missing",
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (list) => {
            list.forEach(({ name, value }) => request.cookies.set(name, value));
            response = NextResponse.next({ request });
            list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          },
        },
      },
    );
    // getUser() revalidates the JWT with Supabase (never trust getSession() on the server).
    try {
      user = (await supabase.auth.getUser()).data.user;
    } catch {
      /* Supabase unreachable / unconfigured: treat as signed out */
    }
  }

  // Private pages must never be served from the browser's back/forward cache after sign-out.
  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  if (isProtected) response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"] };
