import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: {
    default: "OrthoScope Research",
    template: "%s · OrthoScope Research",
  },
  description:
    "Open-source orthopedic imaging research platform for reproducible knee MRI classification experiments, explainable AI and model comparison. Research and educational use only; not a medical device.",
  applicationName: "OrthoScope Research",
};

export const viewport: Viewport = {
  themeColor: "#0b1f33",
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
