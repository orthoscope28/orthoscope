import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "OrthoScope Research — Musculoskeletal imaging research platform",
    template: "%s · OrthoScope Research",
  },
  description:
    "OrthoScope Research is an open research platform for musculoskeletal imaging and computational orthopedics: an anatomical explorer, a body-region imaging workspace, reproducible model experiments, and model comparisons. For research and education only; not a medical device.",
  applicationName: "OrthoScope Research",
  keywords: ["musculoskeletal imaging", "orthopedic research", "MRI", "X-ray", "CT", "reproducible research", "model evaluation", "open science"],
  openGraph: {
    type: "website",
    siteName: "OrthoScope Research",
    title: "OrthoScope Research — Musculoskeletal imaging research platform",
    description:
      "Explore musculoskeletal anatomy, inspect research imaging, compare attention and pooling models, and read the limits of the evidence. Research and education only.",
    url: "/",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "OrthoScope Research — musculoskeletal imaging research platform" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "OrthoScope Research",
    description: "An open research platform for musculoskeletal imaging and computational orthopedics. Research and education only.",
    images: ["/og.png"],
  },
  robots: { index: true, follow: true },
  icons: { icon: "/icon.svg" },
};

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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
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
