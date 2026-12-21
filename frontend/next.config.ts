import type { NextConfig } from "next";

/**
 * The browser talks to the FastAPI backend through relative `/api/...` URLs.
 * Next.js rewrites those calls to the backend origin (BACKEND_URL, default
 * http://127.0.0.1:8000), so no CORS setup is needed in the browser.
 */
const backendUrl = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
