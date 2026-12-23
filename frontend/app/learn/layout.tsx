import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Learn",
  description:
    "Short interactive lessons with a simulated knee MRI: what changes between slices, what preprocessing changes, and what a Grad-CAM heatmap can and cannot tell you. For students; not medical training.",
  path: "/learn",
});

export default function LearnLayout({ children }: { children: ReactNode }) {
  return children;
}
