import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";
import { COUNTS } from "@/lib/contentCounts";

export const metadata = pageMetadata({
  title: "Reference images",
  description: `Explore ${COUNTS.referenceImages} public reference images from Wikimedia Commons: ${COUNTS.xrayImages} X-rays, ${COUNTS.mriImages} MRI slices and ${COUNTS.ctSliceImages} CT slices across ${COUNTS.regions} body regions, plus ${COUNTS.ctStacks} CT slice stacks (${COUNTS.stackSlices} slices). Zoom, bookmark, cite and share exact images. Normal-anatomy examples; not a medical device. Documented pathology cases are kept separately.`,
  path: "/reference",
});

export default function ReferenceLayout({ children }: { children: ReactNode }) {
  return children;
}
