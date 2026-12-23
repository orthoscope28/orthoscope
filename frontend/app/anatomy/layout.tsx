import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Anatomy Explorer",
  description: "Explore musculoskeletal anatomy and see which research datasets, adapters and models cover each bone, joint or soft-tissue structure. Coverage is computed from installed data.",
  path: "/anatomy",
});

export default function AnatomyLayout({ children }: { children: ReactNode }) {
  return children;
}
