import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Explore medical images",
  description:
    "Choose a body part and explore real public X-ray, CT and MRI images. Hover or tap draft outlines on X-rays, or use a real three-plane CT or MRI volume with synchronized crosshairs, window and level controls and a 3D surface view. Labels are clearly marked as unreviewed.",
  path: "/explore",
});

export default function ExploreLayout({ children }: { children: ReactNode }) {
  return children;
}
