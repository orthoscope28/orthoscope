import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "About",
  description: "About OrthoScope, an independent musculoskeletal imaging education and research project by Cole Kim: purpose, current capabilities, limits, privacy, AI disclosure and contact.",
  path: "/about",
});

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
