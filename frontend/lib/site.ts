import type { Metadata } from "next";

/** Shared public-site constants and page metadata helpers. No server-only imports: safe in any component. */

export const SITE_NAME = "OrthoScope";
export const SITE_TITLE = "OrthoScope — Interactive Medical Imaging";
export const SITE_VERSION = "2.0.0";
/** Human-readable date of the last content review. Update this with each release. */
export const SITE_LAST_UPDATED = "2026-12-29";

export const SITE_TAGLINE = "Explore the human body through medical imaging.";
export const SITE_DESCRIPTION =
  "Explore anatomy through interactive X-rays, CT scans and MRI images. Identify structures on real public images, compare views and methods, and test your understanding. Education only, not diagnosis.";
export const SITE_CREATOR = "Cole Kim";

export const OG_IMAGE = {
  url: "/og.png",
  width: 1200,
  height: 630,
  alt: "OrthoScope — Interactive Medical Imaging. Explore real X-ray, CT and MRI images, identify anatomy and test your understanding.",
};

/**
 * Metadata for one public page: unique title and description, canonical path,
 * and matching Open Graph and Twitter fields. Canonical and image URLs are made
 * absolute with the root layout's `metadataBase`.
 */
export function pageMetadata({ title, description, path }: { title: string; description: string; path: string }): Metadata {
  const staticEducation = process.env.NEXT_PUBLIC_EDUCATION_STATIC === "1";
  const configuredSiteUrl = (process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || "").trim();
  // A static educational build without a configured public origin must not bake relative URLs,
  // because Next.js would resolve them against its localhost metadataBase default.
  const omitAbsolute = staticEducation && !configuredSiteUrl;
  const fullTitle = `${title} | ${SITE_NAME}`;
  const metadata: Metadata = {
    title: { absolute: fullTitle },
    description,
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      ...(omitAbsolute ? {} : { url: path, images: [OG_IMAGE] }),
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      ...(omitAbsolute ? {} : { images: [OG_IMAGE] }),
    },
  };
  if (!omitAbsolute) metadata.alternates = { canonical: path };
  return metadata;
}
