import type { MetadataRoute } from "next";
import { SITE_LAST_UPDATED } from "@/lib/site";
import { resolveSiteUrl } from "@/lib/siteUrl";

/** Generated once at build time; the static export needs a static metadata route. */
export const dynamic = "force-static";

const STATIC_EDITION = process.env.NEXT_PUBLIC_EDUCATION_STATIC === "1";

const PUBLIC_PAGES: Array<{ path: string; priority: number; changeFrequency: "weekly" | "monthly" }> = [
  { path: "/", priority: 1.0, changeFrequency: "weekly" },
  { path: "/explore", priority: 1.0, changeFrequency: "weekly" },
  { path: "/compare", priority: 0.9, changeFrequency: "monthly" },
  { path: "/cases", priority: 0.85, changeFrequency: "monthly" },
  { path: "/learn", priority: 0.85, changeFrequency: "monthly" },
  { path: "/workspace", priority: 0.8, changeFrequency: "monthly" },
  { path: "/anatomy", priority: 0.8, changeFrequency: "monthly" },
  { path: "/reference", priority: 0.8, changeFrequency: "monthly" },
  { path: "/search", priority: 0.7, changeFrequency: "monthly" },
  { path: "/educators", priority: 0.7, changeFrequency: "monthly" },
  { path: "/about", priority: 0.6, changeFrequency: "monthly" },
  { path: "/feedback", priority: 0.4, changeFrequency: "yearly" as "monthly" },
];

const FULL_APP_PAGES: Array<{ path: string; priority: number; changeFrequency: "weekly" | "monthly" }> = [
  { path: "/research", priority: 0.6, changeFrequency: "monthly" },
  { path: "/research/model-comparison", priority: 0.6, changeFrequency: "monthly" },
  { path: "/datasets", priority: 0.7, changeFrequency: "monthly" },
  { path: "/experiments", priority: 0.6, changeFrequency: "monthly" },
  { path: "/docs", priority: 0.6, changeFrequency: "monthly" },
  { path: "/validation", priority: 0.6, changeFrequency: "monthly" },
  { path: "/registry", priority: 0.5, changeFrequency: "monthly" },
  { path: "/glossary", priority: 0.5, changeFrequency: "monthly" },
];

/** Generated at build time; the public static build includes only the routes it exports. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = await resolveSiteUrl();
  const lastModified = new Date(`${SITE_LAST_UPDATED}T00:00:00Z`);
  const pages = STATIC_EDITION ? PUBLIC_PAGES : [...PUBLIC_PAGES, ...FULL_APP_PAGES];
  // The static export uses trailingSlash: true, so its canonical URLs end in "/".
  return pages.map((page) => {
    const path = STATIC_EDITION && page.path !== "/" && !page.path.endsWith("/") ? `${page.path}/` : page.path;
    return {
      url: `${siteUrl}${path}`,
      lastModified,
      changeFrequency: page.changeFrequency,
      priority: page.priority,
    };
  });
}
