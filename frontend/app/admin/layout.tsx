import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Owner console",
  description: "Private owner console for OrthoScope Research usage analytics and feedback review.",
  robots: { index: false, follow: false },
  // Private page: do not inherit the public home page's canonical link or preview tags.
  alternates: { canonical: null },
  openGraph: null,
  twitter: null,
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
