import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Model Comparison",
  description: "Compare experiments under identical conditions: AUROC, AUPRC, calibration, paired bootstrap differences and the attention-versus-pooling analysis.",
  path: "/compare",
});

export default function CompareLayout({ children }: { children: ReactNode }) {
  return children;
}
