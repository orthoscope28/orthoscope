import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Model Registry",
  description: "Registered research models with architecture, task type, modality, anatomy region, compatible dataset and evaluation results. Synthetic-data models are labelled.",
};

export default function RegistryLayout({ children }: { children: ReactNode }) {
  return children;
}
