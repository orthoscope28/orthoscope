import type { MetadataRoute } from "next";
import { resolveSiteUrl } from "@/lib/siteUrl";

/** Generated once at build time; the static export needs a static metadata route. */
export const dynamic = "force-static";

/** Generated at build time so the sitemap URL matches the public host. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const siteUrl = await resolveSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Owner console, API routes and private owner-preview atlas content stay out of indexes.
        disallow: ["/admin", "/api/", "/atlas", "/atlas-data/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
