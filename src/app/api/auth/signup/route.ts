import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";
import { signupSchema } from "@/lib/validation/auth";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { isMailerConfigured, sendBusinessEmail } from "@/server/email/mailer";
import { clientIp, isSameOrigin, resolveAppOrigin } from "@/server/http";
import { allow } from "@/server/redis/rate-limit";

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request.headers, publicEnv.NEXT_PUBLIC_APP_URL)) {
    return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
  }
  if (!isMailerConfigured()) {
    return NextResponse.json({ ok: false, fallback: true }, { status: 503 });
  }
  if (!(await allow("auth-signup", clientIp(request.headers), 5, 300))) {
    return NextResponse.json({ ok: false, error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });
  }

  const raw = await request.json().catch(() => null);
  const parsed = signupSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  }

  const { email, password, displayName } = parsed.data;
  const origin = resolveAppOrigin(publicEnv.NEXT_PUBLIC_APP_URL);
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({
    type: "signup",
    email,
    password,
    options: {
      data: { display_name: displayName },
      redirectTo: `${origin}/auth/callback`,
    },
  });

  if (error || !data?.properties) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "weak_password") {
      return NextResponse.json({ ok: false, error: "That password is too weak. Try a longer one." }, { status: 400 });
    }
    return NextResponse.json({ ok: false, error: "Could not create the account. Try a different email." }, { status: 400 });
  }

  const hashedToken = data.properties.hashed_token;
  const confirmUrl = hashedToken
    ? `${origin}/auth/callback?token_hash=${encodeURIComponent(hashedToken)}&type=signup&next=%2Fdashboard`
    : data.properties.action_link;

  const sent = await sendBusinessEmail({
    to: email,
    subject: "Confirm your Quizzzz account",
    content: {
      title: "Confirm your email address",
      greeting: `Hello ${displayName},`,
      body: [
        `Thank you for creating a Quizzzz account for ${email}. Please confirm your email address using the button below to activate your account and start hosting or saving your quiz history.`,
      ],
      ctaLabel: "Confirm email address",
      ctaUrl: confirmUrl,
      footnote: "If you did not sign up for Quizzzz, you can safely ignore this message and no account will be activated.",
    },
  });

  if (!sent.ok) {
    return NextResponse.json({ ok: false, error: "Account was created, but we could not send the verification email. Please try again later." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
