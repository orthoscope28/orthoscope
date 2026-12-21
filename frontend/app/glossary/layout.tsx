import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Glossary",
  description:
    "Plain-language glossary of imaging, machine-learning and dataset terms used in OrthoScope Research: MRI planes, CT windowing, AUROC, calibration, Grad-CAM, attention pooling, MURA, MRNet and more.",
};

export default function GlossaryLayout({ children }: { children: ReactNode }) {
  return children;
}
