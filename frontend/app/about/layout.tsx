import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "About",
  description: "About OrthoScope Research: purpose, audience, data access, privacy, limitations and disclaimer.",
};

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children;
}
