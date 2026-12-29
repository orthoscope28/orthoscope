import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Reference images",
  description:
    "Explore public normal-anatomy reference images from Wikimedia Commons: X-rays across 25 body regions, MRI slices of the knee and brain, single CT slices of the head, and two chest and abdomen/pelvis CT slice stacks. Zoom, bookmark, cite and share exact images. Normal-anatomy examples; not a medical device.",
  path: "/reference",
});

export default function ReferenceLayout({ children }: { children: ReactNode }) {
  return children;
}
