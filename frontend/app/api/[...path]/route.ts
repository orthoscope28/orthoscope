import type { NextRequest } from "next/server";

/**
 * Same-origin proxy from the browser to the FastAPI backend.
 *
 * The browser always calls relative `/api/...` URLs. This route forwards each request
 * to `${BACKEND_URL}/api/...` at request time, so the web image does not need a rebuild
 * when the backend URL changes. It replaces the former build-time Next.js rewrite.
 *
 * Only allow-listed request and response headers are forwarded. No secrets are stored
 * here: owner and research tokens come from the caller's own request headers.
 *
 * Client identity contract with the API: every proxied request carries forwarding
 * headers (`X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Proto`). The API then
 * never treats a proxied caller as a direct local request, and its rate limits key on
 * the visitor address instead of this server's loopback address. When no caller
 * address is visible, `X-Forwarded-For: unknown` is sent and those rare requests share
 * one fallback limit bucket.
 */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UPSTREAM_TIMEOUT_MS = 30_000;
const REQUEST_HEADERS = [
  "accept",
  "content-type",
  "x-owner-token",
  "x-research-token",
  "x-classroom-key",
  "x-participant-token",
  "if-none-match",
];
const RESPONSE_HEADERS = ["content-type", "content-disposition", "cache-control", "etag", "retry-after", "location"];

function backendBase(): string {
  return (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
}

function firstValue(value: string | null): string {
  return (value || "").split(",")[0].trim();
}

async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path } = await ctx.params;
  const target = `${backendBase()}/api/${path.map((segment) => encodeURIComponent(segment)).join("/")}${req.nextUrl.search}`;

  const headers = new Headers();
  for (const name of REQUEST_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }

  const forwardedFor = firstValue(req.headers.get("x-forwarded-for")) || firstValue(req.headers.get("x-real-ip")) || "unknown";
  headers.set("x-forwarded-for", forwardedFor);
  const forwardedHost = firstValue(req.headers.get("x-forwarded-host")) || req.headers.get("host") || req.nextUrl.host;
  if (forwardedHost) headers.set("x-forwarded-host", forwardedHost);
  const forwardedProto = firstValue(req.headers.get("x-forwarded-proto")) || req.nextUrl.protocol.replace(/:$/, "");
  if (forwardedProto) headers.set("x-forwarded-proto", forwardedProto);

  let body: ArrayBuffer | undefined;
  if (req.method !== "GET") {
    const buf = await req.arrayBuffer();
    body = buf.byteLength > 0 ? buf : undefined;
  }

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    const outHeaders = new Headers();
    for (const name of RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) outHeaders.set(name, value);
    }
    if (!outHeaders.has("content-type")) outHeaders.set("content-type", "application/octet-stream");
    outHeaders.set("x-content-type-options", "nosniff");
    const bodyless = upstream.status === 204 || upstream.status === 205 || upstream.status === 304;
    const payload = bodyless ? null : await upstream.arrayBuffer();
    return new Response(payload, { status: upstream.status, headers: outHeaders });
  } catch {
    // Do not leak internal host names or stack traces to the browser.
    return Response.json(
      { error: { code: "backend_unreachable", message: "The research API is not reachable right now. Please try again shortly." } },
      { status: 502, headers: { "cache-control": "no-store" } },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
