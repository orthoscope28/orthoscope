import { headers } from "next/headers";

/**
 * Resolve the public site origin for canonical links, Open Graph URLs, the sitemap,
 * robots.txt and structured data.
 *
 * Order:
 * 1. `SITE_URL` or `NEXT_PUBLIC_SITE_URL` (set this when you use a custom domain, or
 *    when a proxy rewrites the Host header so requests carry only an internal address).
 * 2. The request host: `X-Forwarded-Host` and `Host`, preferring a public hostname over
 *    a private or loopback address. `X-Forwarded-Proto` selects http or https.
 * 3. `http://localhost:3000` for local development without a request scope.
 *
 * Server-only: uses `next/headers`. Import this only from server components and
 * metadata routes.
 */

const ENV_SITE_URL = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");

const HOST_RE = /^[A-Za-z0-9.-]+(:\d{1,5})?$/;
const PRIVATE_HOST_RE = /^(localhost|127\.\d{1,3}\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|0\.0\.0\.0|\[::1\])(:\d+)?$/i;

function firstHeader(value: string | null): string {
  return (value || "").split(",")[0].trim();
}

export async function resolveSiteUrl(): Promise<string> {
  if (ENV_SITE_URL) return ENV_SITE_URL;
  try {
    const h = await headers();
    const candidates = [firstHeader(h.get("x-forwarded-host")), firstHeader(h.get("host"))].filter(Boolean);
    const valid = candidates.filter((c) => HOST_RE.test(c));
    const host = valid.find((c) => !PRIVATE_HOST_RE.test(c)) || valid[0];
    if (host) {
      const forwardedProto = firstHeader(h.get("x-forwarded-proto")).toLowerCase();
      const proto = forwardedProto === "http" || forwardedProto === "https" ? forwardedProto : PRIVATE_HOST_RE.test(host) ? "http" : "https";
      return `${proto}://${host}`;
    }
  } catch {
    /* called outside a request scope (for example at build time) */
  }
  return "http://localhost:3000";
}
