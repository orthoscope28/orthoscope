import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { OG_IMAGE, SITE_CREATOR, SITE_DESCRIPTION, SITE_LAST_UPDATED, SITE_NAME, SITE_TAGLINE, SITE_TITLE } from "@/lib/site";
import { resolveSiteUrl } from "@/lib/siteUrl";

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

const DESCRIPTION_STATIC =
  "An interactive platform for exploring musculoskeletal imaging, learning anatomy and understanding the science behind medical imaging AI. Includes 17 public reference X-ray and MRI images, 2 sampled CT stacks, a 54-entry anatomy explorer, 12 interactive lessons and 3 synthetic knee MRI research demonstrations. Education only; not a medical device.";
const DESCRIPTION_FULL =
  "An interactive platform for exploring musculoskeletal imaging, learning anatomy and understanding the science behind medical imaging AI. Research tools, dataset and model registries, public reference images and an owner-preview atlas; education and research only, not a medical device.";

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
      "musculoskeletal imaging",
      "anatomy explorer",
      "medical imaging education",
      "MRI",
      "CT",
      "X-ray",
      "radiology education",
      "interactive anatomy",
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
        description: `${SITE_TAGLINE} ${SITE_DESCRIPTION} Public reference images and synthetic research demonstrations; for education and research, not diagnosis.` +
          (atlasEnabled ? " Includes a separate owner-preview slice atlas." : ""),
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
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
