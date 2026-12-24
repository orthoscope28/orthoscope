/**
 * Freebuff Sites worker for the OrthoScope default public static build.
 *
 * It serves only the prebuilt static files in `public-demo/education-build`
 * through the Sites assets binding. Missing pages get the exported 404 page
 * with a real 404 status. No API, database, secret or atlas file is served.
 *
 * Adds security headers, long-lived immutable caching for content-hashed
 * assets, revalidation for HTML and no-store for manifests/version.json.
 */

// Hashed app assets and education JSON must keep their raw asset 404.
const ASSET_404_PASSTHROUGH_PREFIXES = ["/_next/", "/education-data/", "/reference-images/", "/review/"];

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=()",
  "Cross-Origin-Opener-Policy": "same-origin",
};

function contentSecurityPolicy(env) {
  // Optional external analytics/feedback collector origin, for example
  // https://collector.example.org (set as a worker env var).
  const extra = typeof env?.ANALYTICS_ORIGIN === "string" && /^https:\/\/[A-Za-z0-9.-]+(:\d+)?$/.test(env.ANALYTICS_ORIGIN)
    ? ` ${env.ANALYTICS_ORIGIN}`
    : "";
  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${extra}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' mailto:",
    "frame-ancestors 'none'",
  ].join("; ");
}

function isAssetRequest(pathname) {
  return ASSET_404_PASSTHROUGH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function cacheControlFor(pathname) {
  if (pathname.startsWith("/_next/static/")) return "public, max-age=31536000, immutable";
  if (pathname.startsWith("/education-data/assets/")) return "public, max-age=31536000, immutable";
  if (pathname === "/education-data/manifest.json") return "no-cache";
  if (pathname.startsWith("/reference-images/")) return "public, max-age=86400";
  if (pathname.startsWith("/review/")) return "public, max-age=3600";
  if (pathname === "/version.json") return "no-store";
  if (pathname === "/robots.txt" || pathname === "/sitemap.xml") return "public, max-age=3600";
  if (pathname === "/og.png" || pathname.startsWith("/icon")) return "public, max-age=86400";
  if (pathname.startsWith("/_next/")) return "public, max-age=0, must-revalidate";
  return "no-cache";
}

function finalize(response, request, env, { htmlFallback = false } = {}) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  headers.set("Content-Security-Policy", contentSecurityPolicy(env));
  const url = new URL(request.url);
  headers.set("Cache-Control", response.status >= 400 ? "no-store" : cacheControlFor(url.pathname));
  if (htmlFallback) headers.set("Content-Type", "text/html; charset=utf-8");
  return new Response(request.method === "HEAD" ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const response = await env.ASSETS.fetch(request);
    const isRead = request.method === "GET" || request.method === "HEAD";
    if (response.status === 404 && isRead && !isAssetRequest(url.pathname)) {
      const notFoundUrl = new URL("/404.html", url);
      const fallback = await env.ASSETS.fetch(new Request(notFoundUrl, { method: request.method }));
      if (fallback.ok) {
        return finalize(new Response(fallback.body, { status: 404, headers: fallback.headers }), request, env, { htmlFallback: true });
      }
    }
    return finalize(response, request, env);
  },
};
