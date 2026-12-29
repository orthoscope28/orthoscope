import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { OG_IMAGE, SITE_CREATOR, SITE_DESCRIPTION, SITE_LAST_UPDATED, SITE_NAME, SITE_TAGLINE, SITE_TITLE } from "@/lib/site";
import { resolveSiteUrl } from "@/lib/siteUrl";
import { COUNTS } from "@/lib/contentCounts";

const staticEducationBuild = process.env.NEXT_PUBLIC_EDUCATION_STATIC === "1";
const configuredSiteUrl = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");

/** Resolve the public origin only when one is configured; a static educational build must never bake localhost URLs. */
async function siteUrlForMetadata(): Promise<string | null> {
  if (staticEducationBuild && !configuredSiteUrl) return null;
  try {
    const url = await resolveSiteUrl();
    return url.startsWith("http://localhost") || url.startsWith("http://127.") ? null : url;
  } catch {
    return configuredSiteUrl || null;
  }
}

const atlasEnabledForMetadata = process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || !staticEducationBuild;

const DESCRIPTION_STATIC = `Explore anatomy through interactive X-rays, CT and MRI volumes. Identify structures on real public images, compare views, read documented cases and test your understanding. Includes ${COUNTS.referenceImages} reference images, ${COUNTS.volumes} labeled volumes, draft outlines and landmark points, learning pathways, a daily anatomy challenge and ${COUNTS.lessons} lessons. Education only; not a medical device.`;
const DESCRIPTION_FULL =
  "Explore anatomy through interactive X-rays, CT scans and MRI images. Identify structures on real public images, compare views and methods, test your understanding, and use clearly separated research tools, datasets and a model comparison. Education and research only; not a medical device.";

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = await siteUrlForMetadata();
  const description = staticEducationBuild ? DESCRIPTION_STATIC : DESCRIPTION_FULL;
  const title = SITE_TITLE;
  const template = `%s | ${SITE_NAME}`;
  const metadata: Metadata = {
    title: { default: title, template },
    description,
    applicationName: SITE_NAME,
    authors: [{ name: SITE_CREATOR }],
    creator: SITE_CREATOR,
    keywords: [
      "interactive anatomy atlas",
      "learn to read X-rays",
      "interactive MRI anatomy",
      "medical imaging for beginners",
      "interactive skeletal anatomy",
      "sports medicine anatomy",
      "CT anatomy viewer",
      "musculoskeletal anatomy quiz",
      "medical imaging education",
      "X-ray",
      "CT",
      "MRI",
      "radiology education",
      ...(atlasEnabledForMetadata ? ["slice atlas", "CT atlas"] : []),
      "model evaluation",
      "open education",
    ],
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      locale: "en",
      ...(siteUrl ? { url: "/", images: [OG_IMAGE] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      ...(siteUrl ? { images: [OG_IMAGE] } : {}),
    },
    robots: { index: true, follow: true },
    icons: { icon: "/icon.svg" },
  };
  if (siteUrl) {
    metadata.metadataBase = new URL(siteUrl);
    metadata.alternates = { canonical: "/" };
  }
  return metadata;
}

export const viewport: Viewport = {
  themeColor: "#161918",
  width: "device-width",
  initialScale: 1,
};

/**
 * Apply the persisted theme before first paint to avoid a flash. Default is light.
 * A tiny inline script is used because the theme is stored client-side only.
 */
const themeInitScript = `(function(){try{var t=window.localStorage.getItem('orthoscope-theme');if(t==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();`;

/** Truthful structured data: the website, the project and the browser application. */
function structuredData(siteUrl: string, atlasEnabled: boolean) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: `${siteUrl}/`,
        name: SITE_NAME,
        alternateName: SITE_TITLE,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
        dateModified: SITE_LAST_UPDATED,
        publisher: { "@type": "Person", name: SITE_CREATOR },
      },
      {
        "@type": "ResearchProject",
        "@id": `${siteUrl}/#project`,
        name: "OrthoScope",
        url: `${siteUrl}/`,
        description:
          "An independent education and research initiative for musculoskeletal imaging: interactive anatomy exploration, public reference images, imaging education with synthetic test data, and reproducible model comparison. Not a medical device.",
        founder: { "@type": "Person", name: SITE_CREATOR },
      },
      {
        "@type": "EducationalApplication",
        "@id": `${siteUrl}/#application`,
        name: SITE_TITLE,
        url: `${siteUrl}/reference/`,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any modern web browser",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        creator: { "@type": "Person", name: SITE_CREATOR },
        description: `${SITE_TAGLINE} ${SITE_DESCRIPTION} Real public reference images, labeled CT and MRI volumes, documented cases, draft anatomical outlines and landmark points, and clearly separated simulated research demonstrations; for education and research, not diagnosis.` +
          (atlasEnabled ? " Includes a separate slice atlas preview." : ""),
      },
    ],
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const siteUrl = await siteUrlForMetadata();
  const jsonLd = siteUrl ? JSON.stringify(structuredData(siteUrl, atlasEnabledForMetadata)).replace(/</g, "\\u003c") : null;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />}
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
