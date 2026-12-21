import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Imaging Workspace",
  description: "Inspect research image series slice by slice, compare planes, view raw and preprocessed images and overlay Grad-CAM explanations. Research visualization only.",
};

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return children;
}
