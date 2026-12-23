import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Learn",
  description: "Interactive musculoskeletal imaging lessons: MRI basics, anatomical planes, slices, CT, MRI and X-ray differences, anatomy, joints, preprocessing, models and validation.",
  path: "/learn",
});

export default function LearnLayout({ children }: { children: ReactNode }) {
  return children;
}
