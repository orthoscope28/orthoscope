/**
 * Freebuff Sites worker for the OrthoScope default public static build.
 *
 * It serves only the prebuilt static files in `public-demo/education-build`
 * through the Sites assets binding. Missing pages get the exported 404 page
 * with a real 404 status. No API, database, secret or atlas file is served.
 */

// Hashed app assets and education JSON must keep their raw asset 404.
const ASSET_404_PASSTHROUGH_PREFIXES = ["/_next/", "/education-data/"];

function isAssetRequest(pathname) {
  return ASSET_404_PASSTHROUGH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const response = await env.ASSETS.fetch(request);
    if (
      response.status === 404 &&
      (request.method === "GET" || request.method === "HEAD") &&
      !isAssetRequest(url.pathname)
    ) {
      const notFoundUrl = new URL("/404.html", url);
      const fallback = await env.ASSETS.fetch(new Request(notFoundUrl, { method: request.method }));
      if (fallback.ok) {
        const headers = new Headers(fallback.headers);
        headers.set("X-Content-Type-Options", "nosniff");
        return new Response(request.method === "HEAD" ? null : fallback.body, {
          status: 404,
          headers,
        });
      }
    }
    return response;
  },
};
