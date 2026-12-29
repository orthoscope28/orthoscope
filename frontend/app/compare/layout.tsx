import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Compare medical images",
  description:
    "Compare 22 pairs of real medical images side by side: shoulder AP versus axial views, brain T1 versus T2 MRI, X-ray versus CT for tibial plateau and hip fractures, normal versus osteoarthritic knee, normal labrum variants versus Bankart lesion, ACL T1 versus PD, chest PA versus lateral, lumbar, hand and ankle views. Each comparison explains what to notice and names its sources.",
  path: "/compare",
});

export default function CompareLayout({ children }: { children: ReactNode }) {
  return children;
}
