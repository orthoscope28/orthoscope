import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Anatomy Explorer",
  description: "Search musculoskeletal bones, joints and soft tissues by common or scientific name. See which structures have viewable imaging and open available studies directly.",
  path: "/anatomy",
});

export default function AnatomyLayout({ children }: { children: ReactNode }) {
  return children;
}
