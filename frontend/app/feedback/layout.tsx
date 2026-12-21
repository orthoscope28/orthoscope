import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Feedback",
  description: "Send private feedback on OrthoScope Research: usability, scientific concerns, missing functionality or potential research uses. Anonymous participation is allowed.",
};

export default function FeedbackLayout({ children }: { children: ReactNode }) {
  return children;
}
