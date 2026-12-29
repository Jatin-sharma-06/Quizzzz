import "server-only";

type HeaderReader = { get(name: string): string | null };

/**
 * Best-effort client IP for rate limiting. Trusts platform-specific headers only when running on that platform,
 * and falls back to the LAST x-forwarded-for hop (the one our own proxy appended; earlier hops are client-controlled).
 */
export function clientIp(h: HeaderReader): string {
  const direct = process.env.VERCEL
    ? h.get("x-vercel-forwarded-for") || h.get("x-real-ip")
    : process.env.NETLIFY
      ? h.get("x-nf-client-connection-ip")
      : h.get("x-real-ip");
  if (direct) {
    const first = direct.split(",")[0].trim();
    if (first) return first;
  }
  const xff = h.get("x-forwarded-for");
  if (xff) {
    const last = xff.split(",").at(-1)?.trim();
    if (last) return last;
  }
  return "unknown";
}

/** Rejects cross-site browser requests. Requests without an Origin header (curl, load tests, server-to-server) pass. */
export function isSameOrigin(h: HeaderReader, appUrl: string): boolean {
  const origin = h.get("origin");
  if (!origin) return true;
  try {
    const o = new URL(origin);
    const app = new URL(appUrl);
    if (o.origin === app.origin) return true;
    const host = h.get("x-forwarded-host")?.split(",")[0].trim() || h.get("host")?.split(",")[0].trim();
    if (!host || /[@/?#\\]/.test(host)) return false;
    const rawProto = h.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
    if (rawProto && rawProto !== "http" && rawProto !== "https") return false;
    const proto = rawProto ? `${rawProto}:` : app.protocol;
    return o.origin === new URL(`${proto}//${host}`).origin;
  } catch {
    return false;
  }
}

/** Returns the configured app URL, or the platform-provided Vercel/Netlify URL when NEXT_PUBLIC_APP_URL is still localhost. Never trusts request headers (prevents host-header poisoning). */
export function resolveAppOrigin(configuredAppUrl: string): string {
  const configured = configuredAppUrl.replace(/\/$/, "");
  if (!/^https?:\/\/localhost(?::\d+)?$/i.test(configured)) return configured;
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProd) return `https://${vercelProd.replace(/^https?:\/\//, "")}`;
  const vercelPreview = process.env.VERCEL_URL?.trim();
  if (vercelPreview) return `https://${vercelPreview.replace(/^https?:\/\//, "")}`;
  const netlifyUrl = process.env.URL?.trim();
  if (netlifyUrl && !/^https?:\/\/localhost(?::\d+)?$/i.test(netlifyUrl)) return netlifyUrl.replace(/\/$/, "");
  return configured;
}
