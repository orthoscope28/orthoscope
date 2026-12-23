import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Glossary",
  description:
    "Plain-language glossary of imaging, machine-learning and dataset terms used in OrthoScope Research: MRI planes, CT windowing, AUROC, calibration, Grad-CAM, attention pooling, MURA, MRNet and more.",
  path: "/glossary",
});

export default function GlossaryLayout({ children }: { children: ReactNode }) {
  return children;
}
