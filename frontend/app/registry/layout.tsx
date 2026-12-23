import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Model Registry",
  description: "Registered research models with architecture, task type, modality, anatomy region, compatible dataset and evaluation results. Synthetic-data models are labelled.",
  path: "/registry",
});

export default function RegistryLayout({ children }: { children: ReactNode }) {
  return children;
}
