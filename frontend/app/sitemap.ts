import type { MetadataRoute } from "next";
import { SITE_LAST_UPDATED } from "@/lib/site";
import { resolveSiteUrl } from "@/lib/siteUrl";

/** Generated per request so URLs match the public host. */
export const dynamic = "force-dynamic";

const PUBLIC_PAGES: Array<{ path: string; priority: number }> = [
  { path: "/", priority: 1.0 },
  { path: "/workspace", priority: 0.9 },
  { path: "/learn", priority: 0.8 },
  { path: "/anatomy", priority: 0.9 },
  { path: "/datasets", priority: 0.8 },
  { path: "/compare", priority: 0.8 },
  { path: "/experiments", priority: 0.7 },
  { path: "/docs", priority: 0.7 },
  { path: "/validation", priority: 0.6 },
  { path: "/registry", priority: 0.6 },
  { path: "/glossary", priority: 0.6 },
  { path: "/about", priority: 0.6 },
  { path: "/feedback", priority: 0.4 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = await resolveSiteUrl();
  const lastModified = new Date(`${SITE_LAST_UPDATED}T00:00:00Z`);
  return PUBLIC_PAGES.map((page) => ({
    url: `${siteUrl}${page.path === "/" ? "/" : page.path}`,
    lastModified,
    changeFrequency: page.path === "/" ? ("weekly" as const) : ("monthly" as const),
    priority: page.priority,
  }));
}
