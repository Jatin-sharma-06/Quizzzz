import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 3000;

type CheckStatus = "ok" | "unconfigured" | "timeout" | "error";

async function probe(
  url: string | undefined,
  credential: string | undefined,
  path: string,
  headers: Record<string, string>,
  verifyBody?: (body: unknown) => boolean,
): Promise<CheckStatus> {
  const base = url?.trim().replace(/\/+$/, "");
  if (!base || !credential?.trim()) return "unconfigured";

  try {
    const res = await fetch(`${base}${path}`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel();
      return "error";
    }
    if (verifyBody) {
      const data: unknown = await res.json();
      return verifyBody(data) ? "ok" : "error";
    }
    await res.body?.cancel();
    return "ok";
  } catch (err) {
    if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
      return "timeout";
    }
    return "error";
  }
}

function checkSupabase(): Promise<CheckStatus> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return probe(url, anonKey, "/auth/v1/health", anonKey ? { apikey: anonKey } : {});
}

function checkRedis(): Promise<CheckStatus> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return probe(
    url,
    token,
    "/ping",
    token ? { Authorization: `Bearer ${token}` } : {},
    (data) => typeof data === "object" && data !== null && "result" in data && data.result === "PONG",
  );
}

/** Lightweight, secret-free readiness check for Supabase Auth and Upstash Redis. */
export async function GET() {
  const [supabase, redis] = await Promise.all([checkSupabase(), checkRedis()]);
  const ok = supabase === "ok" && redis === "ok";
  return NextResponse.json(
    { ok, supabase, redis },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
