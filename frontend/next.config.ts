import path from "node:path";
import type { NextConfig } from "next";
// @ts-expect-error webpack is bundled with Next.js but has no local type declarations.
import webpack from "webpack";

/**
 * Browser API calls use relative `/api/...` URLs. In the full app they are forwarded
 * to the FastAPI backend at request time by `app/api/[...path]/route.ts`, which reads
 * `BACKEND_URL` from the runtime environment (default http://127.0.0.1:8000).
 *
 * The public educational edition is built with NEXT_PUBLIC_EDUCATION_STATIC=1.
 * That build is a pure static export: no API route, Python server, database or Docker
 * is needed, and the browser answers `/api/...` reads from verified JSON files under
 * `/education-data/` through the typed static provider.
 */
const isStaticEducation = process.env.NEXT_PUBLIC_EDUCATION_STATIC === "1";
// Explicit "0"/"1" lets the compiler fold the atlas switch and drop the private
// atlas layer completely from a default public build.
const atlasPreviewEnabled = process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || !isStaticEducation;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_ATLAS_PREVIEW: atlasPreviewEnabled ? "1" : "0",
  },
  webpack(config) {
    if (!atlasPreviewEnabled) {
      // Default public build: swap atlas-only libraries for public stubs before
      // resolution, so no atlas copy, labels or data paths reach the public bundle.
      const libDir = path.join(process.cwd(), "lib");
      config.plugins = config.plugins ?? [];
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^@\/lib\/atlas$/, path.join(libDir, "atlas.public-stub.cjs")),
        new webpack.NormalModuleReplacementPlugin(/^@\/lib\/anatomyViews$/, path.join(libDir, "anatomyViews.public.ts")),
      );
    }
    return config;
  },
  ...(isStaticEducation
    ? {
        output: "export" as const,
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {}),
};

export default nextConfig;
