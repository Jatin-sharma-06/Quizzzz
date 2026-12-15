import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";
import { loginSchema } from "@/lib/validation/auth";
import { createSupabaseServerClient } from "@/server/db/supabase-server";
import { clientIp, isSameOrigin } from "@/server/http";
import { allow } from "@/server/redis/rate-limit";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request.headers, publicEnv.NEXT_PUBLIC_APP_URL)) {
    return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
  }
  if (!(await allow("auth-login", clientIp(request.headers), 10, 300))) {
    return NextResponse.json({ ok: false, error: "Too many sign-in attempts. Please wait a few minutes and try again." }, { status: 429 });
  }

  const raw = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid email or password." }, { status: 400 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email.trim(),
      password: parsed.data.password,
    });

    if (error) {
      if (error.code === "email_not_confirmed") {
        return NextResponse.json({ ok: false, error: "Please verify your email address before signing in." }, { status: 401 });
      }
      return NextResponse.json({ ok: false, error: "Invalid email or password." }, { status: 401 });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not reach the authentication server. Please try again." },
      { status: 503 },
    );
  }
}
