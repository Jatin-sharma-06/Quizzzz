import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { getParticipant } from "@/server/auth/participant";
import { isSameOrigin } from "@/server/http";
import { allowOpen } from "@/server/redis/rate-limit";
import { submitAnswer } from "@/server/services/answer-service";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ questionId: z.string().uuid(), optionId: z.string().uuid() });
const STATUS = { closed: 409, duplicate: 409, invalid: 400, error: 500 } as const;

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request.headers, publicEnv.NEXT_PUBLIC_APP_URL)) {
    return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
  }
  const me = await getParticipant();
  if (!me || me.status !== "active") return NextResponse.json({ ok: false, error: "Not signed in to a quiz." }, { status: 401 });

  if (!(await allowOpen("answer", me.id, 30, 10))) return NextResponse.json({ ok: false, error: "Slow down." }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });

  const res = await submitAnswer(me, parsed.data.questionId, parsed.data.optionId);
  if (res.ok) return NextResponse.json({ ok: true });
  return NextResponse.json({ ok: false, error: res.error, code: res.code }, { status: STATUS[res.code] });
}
