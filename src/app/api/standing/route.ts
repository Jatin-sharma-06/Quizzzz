import { NextResponse } from "next/server";
import { z } from "zod";
import { getParticipant } from "@/server/auth/participant";
import { createSupabaseAdminClient } from "@/server/db/supabase-server";
import { allowOpen } from "@/server/redis/rate-limit";
import { getFinalResults, getMyStanding } from "@/server/services/standings-service";
import { parseSettings } from "@/lib/validation/quiz";

export const dynamic = "force-dynamic";
const body = z.object({ questionId: z.string().uuid().optional() });

/**
 * "Where am I?" for a player. After a closed question: their own rank/score from the Redis snapshot.
 * After the quiz ended (no questionId needed): the final top 10 plus their own line.
 */
export async function POST(req: Request) {
  const me = await getParticipant();
  if (!me || me.status !== "active") return NextResponse.json({ error: "Not in a quiz" }, { status: 401 });
  if (!(await allowOpen("standing", me.id, 20, 10))) return NextResponse.json({ error: "Slow down" }, { status: 429 });
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const headers = { "Cache-Control": "no-store" };

  const { data: s } = await createSupabaseAdminClient().from("quiz_sessions").select("status,settings").eq("id", me.sessionId).maybeSingle();
  const settings = parseSettings(s?.settings);
  if (s?.status === "COMPLETED") {
    if (!settings.showResults) return NextResponse.json({ hidden: true }, { headers });
    return NextResponse.json({ final: await getFinalResults(me.sessionId, { limit: 10, participantId: me.id }) }, { headers });
  }
  if (settings.leaderboard === "end_only") return NextResponse.json({ hidden: true }, { headers });
  if (!parsed.data.questionId) return NextResponse.json({ error: "questionId required" }, { status: 400 });
  const standing = await getMyStanding(me.sessionId, me.id, parsed.data.questionId);
  if (!standing) return NextResponse.json({ error: "Standings not available yet" }, { status: 409, headers });
  return NextResponse.json({ standing }, { headers });
}
