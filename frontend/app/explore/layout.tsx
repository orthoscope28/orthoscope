import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Explore medical images",
  description:
    "Choose a body part and explore real public X-ray, CT and MRI images. Hover or tap a structure to identify it, read what it does and see how it appears on imaging. Draft anatomical outlines are clearly marked as unreviewed.",
  path: "/explore",
});

export default function ExploreLayout({ children }: { children: ReactNode }) {
  return children;
}
