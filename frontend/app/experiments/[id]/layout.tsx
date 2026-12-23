import type { Metadata } from "next";
import type { ReactNode } from "react";
import { pageMetadata } from "@/lib/site";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const safeId = /^[A-Za-z0-9._-]{1,64}$/.test(id) ? id : "record";
  return pageMetadata({
    title: `Experiment ${safeId}`,
    description: "Stored experiment record: configuration, training history, evaluation metrics, calibration, robustness checks, error analysis and exports.",
    path: `/experiments/${encodeURIComponent(safeId)}`,
  });
}

export default function ExperimentRecordLayout({ children }: { children: ReactNode }) {
  return children;
}
