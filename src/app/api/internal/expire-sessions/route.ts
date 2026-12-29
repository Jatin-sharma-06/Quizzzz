import { NextResponse, type NextRequest } from "next/server";
import { verifyQStash } from "@/server/jobs/qstash";
import { expireStaleSessionsStrict } from "@/server/services/expiry-service";

export const dynamic = "force-dynamic";

/**
 * Hourly QStash schedule (see scripts/schedule-expiry.mjs): ends every session open for more than 24 hours.
 * Same signature check as the close-question job, so only QStash can trigger it. Idempotent.
 */
export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (!(await verifyQStash(request.headers.get("upstash-signature"), raw))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }
  const result = await expireStaleSessionsStrict();
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 500 });
  }
  return NextResponse.json({ ok: true, ended: result.expired.length });
}
