import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Reference images",
  description:
    "Explore 15 public normal-anatomy X-rays including the cervical spine, chest and abdomen/pelvis CT slice stacks, and two knee MRI slices. Zoom, bookmark, cite and share exact slices. Normal-anatomy examples; not a medical device.",
  path: "/reference",
});

export default function ReferenceLayout({ children }: { children: ReactNode }) {
  return children;
}
