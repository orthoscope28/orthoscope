import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";
import { OG_IMAGE, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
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

const ATLAS_DESCRIPTION_STATIC =
  "Explore anatomy, one slice at a time: public reference CT volumes, bone shape models and a simulated knee MRI lesson with verified heatmaps. Education only; not a medical device.";
const ATLAS_DESCRIPTION_FULL =
  "An open research and education platform for musculoskeletal imaging: explore a slice atlas of public reference CT volumes and bone shape models, inspect a synthetic knee MRI exercise, and read reproducible model comparisons. Not a medical device.";

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = await siteUrlForMetadata();
  const description = atlasEnabledForMetadata ? (staticEducationBuild ? ATLAS_DESCRIPTION_STATIC : ATLAS_DESCRIPTION_FULL) : SITE_DESCRIPTION;
  const title = staticEducationBuild
    ? "OrthoScope — Musculoskeletal imaging research and education"
    : "OrthoScope Research — Musculoskeletal imaging research and education";
  const template = staticEducationBuild ? "%s · OrthoScope" : "%s · OrthoScope Research";
  const siteName = staticEducationBuild ? "OrthoScope" : SITE_NAME;
  const metadata: Metadata = {
    title: { default: title, template },
    description,
    applicationName: siteName,
    keywords: [
      "musculoskeletal imaging",
      "orthopedic research",
      "MRI",
      "X-ray",
      "CT",
      ...(atlasEnabledForMetadata ? ["slice atlas", "CT atlas"] : []),
      "reproducible research",
      "model evaluation",
      "open science",
      "anatomy explorer",
    ],
    openGraph: {
      type: "website",
      siteName,
      title,
      description,
      ...(siteUrl ? { url: "/", images: [OG_IMAGE] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: siteName,
      description,
      ...(siteUrl ? { images: ["/og.png"] } : {}),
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

/** Truthful structured data: the website, the research project, and the browser-based workspace. */
function structuredData(siteUrl: string, atlasEnabled: boolean) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        url: `${siteUrl}/`,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
      },
      {
        "@type": "ResearchProject",
        "@id": `${siteUrl}/#project`,
        name: SITE_NAME,
        url: `${siteUrl}/`,
        description:
          "An open research and education project that studies attention-based slice aggregation for musculoskeletal MRI classification under controlled conditions, alongside a full-body anatomy registry and dataset registry.",
      },
      {
        "@type": "WebApplication",
        "@id": `${siteUrl}/#workspace`,
        name: "OrthoScope Imaging Workspace",
        url: `${siteUrl}/workspace`,
        applicationCategory: "EducationalApplication",
        operatingSystem: "Any modern web browser",
        isAccessibleForFree: true,
        description:
          "Browser-based research viewer for synthetic demonstration MRI series with slice navigation, preprocessing comparison, anatomy explorer and model comparison." +
          (atlasEnabled
            ? " Includes a separate owner-preview slice atlas of public reference CT volumes and bone shape models. For research and education only; not a medical device."
            : " For research and education only; not a medical device."),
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
