import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Imaging Workspace",
  description: "Inspect research image series slice by slice, compare planes, view raw and preprocessed images and overlay Grad-CAM explanations. Research visualization only.",
  path: "/workspace",
});

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return children;
}
