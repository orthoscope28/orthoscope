import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "For educators and reviewers",
  description:
    "OrthoScope teaching collections, classroom activities, shareable links, citation tools, printable materials and a structured medical review packet with an editable review register.",
  path: "/educators",
});

export default function EducatorsLayout({ children }: { children: ReactNode }) {
  return children;
}
