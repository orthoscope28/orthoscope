import type { MetadataRoute } from "next";
import { resolveSiteUrl } from "@/lib/siteUrl";

/** Generated per request so the sitemap URL matches the public host. */
export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const siteUrl = await resolveSiteUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // The owner console is token-protected; keep it out of search indexes as well.
        disallow: ["/admin", "/api/"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
