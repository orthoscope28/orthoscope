import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Dataset Library",
  description: "Installed datasets and the research dataset registry: modalities, anatomy, task types, licenses, access terms and integration status for MRNet, MURA, FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX and TotalSegmentator.",
};

export default function DatasetsLayout({ children }: { children: ReactNode }) {
  return children;
}
