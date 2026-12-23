import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "About",
  description: "About OrthoScope Research: purpose, what exists now, data licences, privacy, how to cite, safeguards and AI-assistance disclosure.",
  path: "/about",
});

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
