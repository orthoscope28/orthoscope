import { Suspense } from "react";
import { ExploreClient } from "@/components/explore/ExploreClient";

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1180px]">
          <div className="h-8 w-56 rounded bg-surface3 skeleton" aria-hidden />
          <div className="mt-4 h-[420px] w-full rounded-lg border border-line bg-surface" aria-hidden />
          <p className="sr-only">Loading Explore</p>
        </div>
      }
    >
      <ExploreClient />
    </Suspense>
  );
}
