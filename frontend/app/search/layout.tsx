import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Search",
  description:
    "Search OrthoScope anatomy entries, public reference images, labelled CT and MRI volumes, documented cases, interactive lessons and research methods. Searches run in your browser.",
  path: "/search",
});

export default function SearchLayout({ children }: { children: ReactNode }) {
  return children;
}
