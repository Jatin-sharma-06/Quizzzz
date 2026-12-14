import "server-only";

type HeaderReader = { get(name: string): string | null };

/**
 * Best-effort client IP for rate limiting. Prefers headers the hosting platform sets itself (Vercel overwrites them),
 * and only then falls back to the LAST x-forwarded-for hop (the one our own proxy appended; earlier hops are client-controlled).
 */
export function clientIp(h: HeaderReader): string {
  // Previous: did not check Netlify's platform-set `x-nf-client-connection-ip`, so Netlify deployments fell back to x-forwarded-for.
  // const direct = h.get("x-vercel-forwarded-for") || h.get("x-real-ip");
  const direct = h.get("x-nf-client-connection-ip") || h.get("x-vercel-forwarded-for") || h.get("x-real-ip");
  if (direct) return direct.split(",")[0].trim();
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",").at(-1)!.trim();
  return "unknown";
}

/** Rejects cross-site browser requests. Requests without an Origin header (curl, load tests, server-to-server) pass. */
export function isSameOrigin(h: HeaderReader, appUrl: string): boolean {
  const origin = h.get("origin");
  if (!origin) return true;
  try {
    const o = new URL(origin);
    const host = h.get("x-forwarded-host") || h.get("host");
    return o.origin === new URL(appUrl).origin || (!!host && o.host === host);
  } catch {
    return false;
  }
}
