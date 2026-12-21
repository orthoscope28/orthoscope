import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Research Documentation",
  description: "Methodology, installation, dataset registry, analytics definitions, security, privacy and research limitations for OrthoScope Research.",
};

export default function DocsLayout({ children }: { children: ReactNode }) {
  return children;
}
