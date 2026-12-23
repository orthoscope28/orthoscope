import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Validation",
  description: "Validation summary, robustness checks, calibration, limitations and reporting standards for OrthoScope Research.",
  path: "/validation",
});

export default function ValidationLayout({ children }: { children: ReactNode }) {
  return children;
}
