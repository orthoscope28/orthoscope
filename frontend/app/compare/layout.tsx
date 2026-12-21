import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Model Comparison",
  description: "Compare experiments under identical conditions: AUROC, AUPRC, calibration, paired bootstrap differences and the attention-versus-pooling analysis.",
};

export default function CompareLayout({ children }: { children: ReactNode }) {
  return children;
}
