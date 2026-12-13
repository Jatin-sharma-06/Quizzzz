import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/dashboard", "/quizzes", "/sessions", "/profile", "/history", "/mymamji"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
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
  let user = null;
  try {
    user = (await supabase.auth.getUser()).data.user;
  } catch {
    /* Supabase unreachable / unconfigured: treat as signed out */
  }
  const path = request.nextUrl.pathname;
  // Private pages must never be served from the browser's back/forward cache after sign-out.
  const isPrivate = PROTECTED.some((p) => path === p || path.startsWith(p + "/")) || path.startsWith("/play/");
  if (!user && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  if (isPrivate) response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"] };
