import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Imaging Workspace",
  description: "Inspect simulated knee MRI series slice by slice, compare anatomical planes, view original, processed and model input images, and overlay verified Grad-CAM heatmaps. Research and education only.",
  path: "/workspace",
});

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return children;
}
