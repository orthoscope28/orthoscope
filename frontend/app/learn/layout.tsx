import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";
import { COUNTS } from "@/lib/contentCounts";

export const metadata = pageMetadata({
  title: "Learn",
  description: `${COUNTS.lessons} interactive medical imaging lessons in four learning pathways: imaging basics, human anatomy, sports medicine, and advanced imaging and responsible AI. Each lesson has a hands-on activity, knowledge check, explanation and related scans.`, 
  path: "/learn",
});

export default function LearnLayout({ children }: { children: ReactNode }) {
  return children;
}
