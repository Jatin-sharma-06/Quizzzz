import { NextResponse, type NextRequest } from "next/server";
import { getParticipant } from "@/server/auth/participant";
import { getCurrentUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/db/supabase-server";
import { allowOpen } from "@/server/redis/rate-limit";
import { createTokenRequest } from "@/server/realtime/ably";
import { uuidSchema } from "@/lib/validation/quiz";

export const dynamic = "force-dynamic";

/**
 * Issues a scoped Ably token request. The caller's role is decided HERE from server-verified identity
 * (participant cookie or Supabase user), never from a query parameter.
 */
export async function GET(request: NextRequest) {
  const sessionId = uuidSchema.safeParse(request.nextUrl.searchParams.get("sessionId"));
  if (!sessionId.success) return NextResponse.json({ error: "Invalid session" }, { status: 400 });

  try {
    const participant = await getParticipant();
    if (participant && !(await allowOpen("ably-token", participant.id, 10, 60))) return NextResponse.json({ error: "Slow down" }, { status: 429 });
    if (participant && participant.sessionId === sessionId.data && participant.status === "active") {
      const token = await createTokenRequest("participant", sessionId.data, `p:${participant.id}`);
      return NextResponse.json(token, { headers: { "Cache-Control": "no-store" } });
    }

    const user = await getCurrentUser();
    if (user) {
      if (!(await allowOpen("ably-host", user.id, 20, 60))) return NextResponse.json({ error: "Slow down" }, { status: 429 });
      const supabase = await createSupabaseServerClient();
      const { data } = await supabase.from("quiz_sessions").select("id").eq("id", sessionId.data).maybeSingle(); // RLS: host/admin only
      if (data) {
        const token = await createTokenRequest("host", sessionId.data, `h:${user.id}`);
        return NextResponse.json(token, { headers: { "Cache-Control": "no-store" } });
      }
    }
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  } catch (err) {
    console.error("[ably-token] failed", err);
    return NextResponse.json({ error: "Realtime unavailable" }, { status: 500 });
  }
}
