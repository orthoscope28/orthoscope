import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "About, sources and review",
  description:
    "About OrthoScope 2.0: why it exists, how the interactive outlines and volume labels are made, what is real and what is draft, full image credits and licences, medical review status, privacy, accessibility, version history and contact.",
  path: "/about",
});

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
