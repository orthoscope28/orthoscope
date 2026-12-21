import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Experiments",
  description: "Experiment records: configuration, training history, evaluation metrics, robustness checks, explainability entries and exports.",
};

export default function ExperimentsLayout({ children }: { children: ReactNode }) {
  return children;
}
