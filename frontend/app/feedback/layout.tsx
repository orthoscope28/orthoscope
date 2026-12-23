import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Feedback",
  description: "Send private feedback on OrthoScope Research: usability, scientific concerns, missing functionality or potential research uses. Anonymous participation is allowed.",
  path: "/feedback",
});

export default function FeedbackLayout({ children }: { children: ReactNode }) {
  return children;
}
