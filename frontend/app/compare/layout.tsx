import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Model Comparison",
  description: "Compare two matched knee MRI experiments on the synthetic fixture: AUROC, AUPRC, calibration, paired bootstrap differences and slice aggregation methods. Synthetic data only.",
  path: "/compare",
});

export default function CompareLayout({ children }: { children: ReactNode }) {
  return children;
}
