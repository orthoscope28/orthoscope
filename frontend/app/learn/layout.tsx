import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Learn",
  description: "18 interactive medical imaging lessons: MRI basics and weighting, anatomical planes and real CT volumes, CT, MRI and X-ray differences, anatomy, joints, the shoulder labrum, knee ligaments, fractures on X-ray and CT, normal variants, preprocessing, models and validation.",
  path: "/learn",
});

export default function LearnLayout({ children }: { children: ReactNode }) {
  return children;
}
