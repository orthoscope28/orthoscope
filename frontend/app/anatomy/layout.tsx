import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Anatomy Explorer",
  description: "Explore musculoskeletal anatomy and see which research datasets, adapters and models cover each bone, joint or soft-tissue structure. Coverage is computed from installed data.",
};

export default function AnatomyLayout({ children }: { children: ReactNode }) {
  return children;
}
