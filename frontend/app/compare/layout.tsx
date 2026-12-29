import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Compare medical images",
  description:
    "Compare real medical images side by side: knee X-ray views, T1-weighted and fat-suppressed MRI, X-ray versus CT, X-ray versus MRI, shoulder, wrist, ankle, elbow and cervical spine views. Each comparison explains what to notice and names its sources.",
  path: "/compare",
});

export default function CompareLayout({ children }: { children: ReactNode }) {
  return children;
}
