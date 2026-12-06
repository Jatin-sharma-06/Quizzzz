import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifyQStash } from "@/server/jobs/qstash";
import { closeIfExpired } from "@/server/services/engine-service";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ sessionId: z.string().uuid(), questionId: z.string().uuid() });

/**
 * Called by QStash when a question's deadline passes. The signature is verified over the RAW body.
 * Idempotent: stale jobs (question moved on, paused, deadline extended by a resume) simply do nothing.
 */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!(await verifyQStash(request.headers.get("upstash-signature"), raw))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  let json: unknown = null;
  try {
    json = JSON.parse(raw);
  } catch {
    /* falls through to the 400 below */
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  await closeIfExpired(parsed.data.sessionId);
  return NextResponse.json({ ok: true });
}
