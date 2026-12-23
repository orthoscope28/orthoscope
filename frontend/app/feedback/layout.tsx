import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Feedback",
  description: "Share optional feedback on OrthoScope: what you tried, ease of use, confusing parts and ideas for improvement. No medical information is needed.",
  path: "/feedback",
});

export default function FeedbackLayout({ children }: { children: ReactNode }) {
  return children;
}
