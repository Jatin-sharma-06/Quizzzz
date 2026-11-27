"use server";

import { headers } from "next/headers";
import { setParticipantCookie } from "@/server/auth/participant";
import { joinSession } from "@/server/services/participant-service";
import { joinInputSchema } from "@/lib/validation/session";

type Res = { ok: true; code: string } | { ok: false; error: string };

async function clientIp(): Promise<string> {
  const h = await headers();
  // On Vercel x-forwarded-for is set by the platform; take the first (client) hop.
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

export async function joinAction(input: unknown): Promise<Res> {
  const parsed = joinInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const res = await joinSession(parsed.data, await clientIp());
  if (!res.ok) return res;
  await setParticipantCookie(res.data.token);
  return { ok: true, code: res.data.code };
}
