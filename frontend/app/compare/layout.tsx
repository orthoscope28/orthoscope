import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";
import { COUNTS } from "@/lib/contentCounts";

export const metadata = pageMetadata({
  title: "Compare medical images",
  description: `Compare ${COUNTS.comparisons} pairs of medical images side by side: shoulder views, brain T1 versus T2 MRI, X-ray versus CT for fractures, normal versus osteoarthritic knee, shoulder labrum variants, ACL sequences, chest, spine, hand, wrist, ankle and foot views. Each comparison explains what to notice and names its sources.`, 
  path: "/compare",
});

export default function CompareLayout({ children }: { children: ReactNode }) {
  return children;
}
