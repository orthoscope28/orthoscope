import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Validation",
  description: "Validation summary, robustness checks, calibration, limitations and reporting standards for OrthoScope Research.",
};

export default function ValidationLayout({ children }: { children: ReactNode }) {
  return children;
}
