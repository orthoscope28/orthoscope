import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Dataset Library",
  description: "Installed datasets and the research dataset registry: modalities, anatomy, task types, licences, access terms and integration status for MRNet, MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX and TotalSegmentator.",
  path: "/datasets",
});

export default function DatasetsLayout({ children }: { children: ReactNode }) {
  return children;
}
