import { NextResponse, type NextRequest } from "next/server";
import { setParticipantCookie } from "@/server/auth/participant";
import { getCurrentUser } from "@/server/auth/session";
import { joinSession } from "@/server/services/participant-service";
import { joinInputSchema } from "@/lib/validation/session";
import { publicEnv } from "@/lib/env";
import { clientIp, isSameOrigin } from "@/server/http";

export const dynamic = "force-dynamic";

/** JSON join endpoint (same logic and rate limits as the join form). Used by load tests and API clients. */
export async function POST(request: NextRequest) {
  // Blocks cross-site pages from silently enrolling a visitor in a quiz (the endpoint sets a cookie).
  if (!isSameOrigin(request.headers, publicEnv.NEXT_PUBLIC_APP_URL)) return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
  const parsed = joinInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  const user = await getCurrentUser();
  const res = await joinSession(parsed.data, clientIp(request.headers), user?.id);
  if (!res.ok) return NextResponse.json({ ok: false, error: res.error }, { status: res.rateLimited ? 429 : 400 });
  await setParticipantCookie(res.data.token);
  return NextResponse.json({ ok: true, code: res.data.code });
}
