import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Research Documentation",
  description: "Methodology, installation, dataset registry, deployment, analytics definitions, security, privacy and research limitations for OrthoScope Research.",
  path: "/docs",
});

export default function DocsLayout({ children }: { children: ReactNode }) {
  return children;
}
