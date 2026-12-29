import { Suspense } from "react";
import { CompareExperience } from "@/components/explore/CompareExperience";

export default function ComparePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1180px]">
          <div className="h-8 w-64 rounded bg-surface3 skeleton" aria-hidden />
          <div className="mt-4 h-[420px] w-full rounded-lg border border-line bg-surface" aria-hidden />
          <p className="sr-only">Loading Compare</p>
        </div>
      }
    >
      <CompareExperience />
    </Suspense>
  );
}
