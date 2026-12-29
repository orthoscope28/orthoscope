import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Imaging activity sheet · OrthoScope",
  description: "A shareable OrthoScope lesson collection with knowledge checks, imaging examples and an optional instructor answer key.",
  robots: { index: false, follow: false },
};

export default function AssignmentLayout({ children }: { children: React.ReactNode }) {
  return children;
}
