import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";
import { shareCodeSchema, submitPayloadSchema, validateSubmission } from "@/lib/validation/form";
import { getCurrentUser } from "@/server/auth/session";
import { clientIp, isSameOrigin } from "@/server/http";
import { allow } from "@/server/redis/rate-limit";
import {
  getPublicAggregations,
  getPublicFormByCode,
  hashVoterToken,
  isFormExpired,
  submitFormResponse,
} from "@/server/services/form-service";

export const dynamic = "force-dynamic";

const VOTER_COOKIE = "qf_voter";

/** Public/signed-in form submission endpoint. Route segment is `[id]` (holding the share code) to match sibling `[id]/export`. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(request.headers, publicEnv.NEXT_PUBLIC_APP_URL)) {
    return NextResponse.json({ ok: false, error: "Forbidden." }, { status: 403 });
  }

  const { id: rawCode } = await params;
  const parsedCode = shareCodeSchema.safeParse(rawCode);
  if (!parsedCode.success) {
    return NextResponse.json({ ok: false, error: "Invalid form code." }, { status: 400 });
  }
  const code = parsedCode.data;

  const ip = clientIp(request.headers);
  if (!(await allow("form-submit", `${ip}:${code}`, 20, 60))) {
    return NextResponse.json({ ok: false, error: "Too many submissions. Please wait a minute and try again." }, { status: 429 });
  }

  const form = await getPublicFormByCode(code);
  if (!form || form.status !== "open" || isFormExpired(form)) {
    return NextResponse.json({ ok: false, error: "This form is no longer accepting responses." }, { status: 404 });
  }

  const user = await getCurrentUser();
  if (form.requireLogin && !user) {
    return NextResponse.json({ ok: false, error: "Please sign in to submit a response.", code: "login" }, { status: 401 });
  }

  const rawBody = await request.json().catch(() => null);
  const parsedBody = submitPayloadSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json({ ok: false, error: "Invalid submission." }, { status: 400 });
  }

  const validated = validateSubmission(form.fields, parsedBody.data.answers);
  if (!validated.ok) {
    return NextResponse.json({ ok: false, error: validated.error, fieldId: validated.fieldId }, { status: 400 });
  }

  const cookieStore = await cookies();
  let voterToken = cookieStore.get(VOTER_COOKIE)?.value;
  let issuedNewCookie = false;
  if (!voterToken) {
    voterToken = randomBytes(24).toString("hex");
    issuedNewCookie = true;
  }

  const res = await submitFormResponse({
    formId: form.id,
    userId: user?.id ?? null,
    voterHash: hashVoterToken(voterToken),
    answers: validated.answers,
  });

  if (!res.ok) {
    const status = res.code === "login" ? 401 : res.code === "duplicate" ? 409 : res.code === "closed" ? 410 : res.code === "invalid" ? 400 : 500;
    return NextResponse.json({ ok: false, error: res.error, code: res.code }, { status });
  }

  const aggregations = form.showResultsAfterSubmit ? await getPublicAggregations(form.id, form.fields) : null;
  const response = NextResponse.json({
    ok: true,
    responseCount: form.responseCount + 1,
    aggregations,
  });

  if (issuedNewCookie && !form.allowMultipleResponses) {
    response.cookies.set(VOTER_COOKIE, voterToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return response;
}
