import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Research",
  description:
    "OrthoScope research tools: synthetic knee MRI imaging workspace, matched model comparison, experiments, model registry, validation, datasets and documentation. Synthetic demonstrations are labelled separately from real public reference images.",
  path: "/research",
});

export default function ResearchLayout({ children }: { children: ReactNode }) {
  return children;
}
