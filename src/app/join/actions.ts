"use server";

import { headers } from "next/headers";
import { clearParticipantCookie, getParticipant, setParticipantCookie } from "@/server/auth/participant";
import { getCurrentUser } from "@/server/auth/session";
import { joinSession, leaveSession, resumeMyParticipation } from "@/server/services/participant-service";
import { allowOpen } from "@/server/redis/rate-limit";
import { joinInputSchema } from "@/lib/validation/session";
import { uuidSchema } from "@/lib/validation/quiz";
import { clientIp } from "@/server/http";

type Res = { ok: true; code: string } | { ok: false; error: string };

export async function joinAction(input: unknown): Promise<Res> {
  const parsed = joinInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const user = await getCurrentUser();
  const res = await joinSession(parsed.data, clientIp(await headers()), user?.id);
  if (!res.ok) return res;
  await setParticipantCookie(res.data.token);
  return { ok: true, code: res.data.code };
}

export async function resumeParticipationAction(sessionId: unknown): Promise<Res> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Please sign in." };
  const id = uuidSchema.safeParse(sessionId);
  if (!id.success) return { ok: false, error: "Invalid session." };
  const res = await resumeMyParticipation(id.data);
  if (!res.ok) return res;
  await setParticipantCookie(res.data.token);
  return { ok: true, code: res.data.code };
}

/** "Leave quiz": really leaves (frees the seat and name) and forgets this browser. Always ends signed out of the quiz. */
export async function leaveQuizAction(): Promise<{ ok: true }> {
  const me = await getParticipant();
  const tokenHash = await clearParticipantCookie();
  if (me && (await allowOpen("leave", me.id, 5, 60))) await leaveSession(me, tokenHash);
  return { ok: true };
}
