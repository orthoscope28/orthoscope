import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Experiments",
  description: "Experiment records: configuration, training history, evaluation metrics, robustness checks, explainability entries and exports.",
  path: "/experiments",
});

export default function ExperimentsLayout({ children }: { children: ReactNode }) {
  return children;
}
