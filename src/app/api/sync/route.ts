import { NextResponse } from "next/server";
import { getParticipant } from "@/server/auth/participant";
import { allowOpen } from "@/server/redis/rate-limit";
import { closeIfExpired, getLiveState } from "@/server/services/engine-service";

export const dynamic = "force-dynamic";

/**
 * Player fallback: "close the question if it has expired, then tell me the current state". Used when a player's
 * timer ends without a reveal arriving (late/missing job) and after a realtime reconnect. Safe to call anytime.
 */
export async function POST() {
  const me = await getParticipant();
  if (!me || me.status !== "active") return NextResponse.json({ error: "Not in a quiz" }, { status: 401 });
  if (!(await allowOpen("sync", me.id, 20, 10))) return NextResponse.json({ error: "Slow down" }, { status: 429 });
  await closeIfExpired(me.sessionId);
  return NextResponse.json(await getLiveState(me.sessionId, me.id), { headers: { "Cache-Control": "no-store" } });
}
