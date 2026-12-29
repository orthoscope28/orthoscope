import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Model comparison",
  description: "Compare two matched knee MRI experiments on the synthetic fixture: AUROC, AUPRC, calibration, paired bootstrap differences and slice aggregation methods. Synthetic data only.",
  path: "/research/model-comparison",
});

export default function ModelComparisonLayout({ children }: { children: ReactNode }) {
  return children;
}
