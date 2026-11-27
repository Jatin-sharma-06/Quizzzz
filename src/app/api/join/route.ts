import { NextResponse, type NextRequest } from "next/server";
import { setParticipantCookie } from "@/server/auth/participant";
import { joinSession } from "@/server/services/participant-service";
import { joinInputSchema } from "@/lib/validation/session";

export const dynamic = "force-dynamic";

/** JSON join endpoint (same logic and rate limits as the join form). Used by load tests and API clients. */
export async function POST(request: NextRequest) {
  const parsed = joinInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." }, { status: 400 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
  const res = await joinSession(parsed.data, ip);
  if (!res.ok) return NextResponse.json(res, { status: res.error.startsWith("Too many") ? 429 : 400 });
  await setParticipantCookie(res.data.token);
  return NextResponse.json({ ok: true, code: res.data.code });
}
