import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env";
import { forgotSchema } from "@/lib/validation/auth";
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
  if (!(await allow("auth-forgot", clientIp(request.headers), 5, 300))) {
    return NextResponse.json({ ok: false, error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });
  }

  const raw = await request.json().catch(() => null);
  const parsed = forgotSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid email." }, { status: 400 });
  }

  const { email } = parsed.data;
  const origin = resolveAppOrigin(publicEnv.NEXT_PUBLIC_APP_URL);
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.generateLink({
    type: "recovery",
    email,
    options: {
      redirectTo: `${origin}/auth/callback?next=/reset-password`,
    },
  });

  // Never reveal whether the email is registered.
  if (!error && data?.properties) {
    const hashedToken = data.properties.hashed_token;
    const resetUrl = hashedToken
      ? `${origin}/auth/callback?token_hash=${encodeURIComponent(hashedToken)}&type=recovery&next=%2Freset-password`
      : data.properties.action_link;

    await sendBusinessEmail({
      to: email,
      subject: "Reset your Quizzzz password",
      content: {
        title: "Reset your password",
        greeting: "Hello,",
        body: [
          `We received a request to reset the password for your Quizzzz account (${email}). Use the button below to choose a new password.`,
        ],
        ctaLabel: "Reset password",
        ctaUrl: resetUrl,
        footnote:
          "For your security, this link expires shortly and can only be used once. If you did not request a password reset, no action is needed and your current password remains unchanged.",
      },
    });
  }

  return NextResponse.json({ ok: true });
}
