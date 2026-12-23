import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Slice atlas",
  description:
    "Explore a verified CT reference volume or a bone cross-section model slice by slice. Owner preview; education only, not a diagnosis.",
  path: "/atlas/",
});

export default function AtlasLayout({ children }: { children: ReactNode }) {
  return children;
}
