"use client";

import { useEffect, useState } from "react";
import { isAnalyticsOptedOut, setAnalyticsOptOut } from "@/lib/analytics";
import { analyticsEndpointUrl } from "@/lib/contact";

/**
 * Privacy notice and local opt-out control. Shown on the About page and inside
 * the footer disclosure.
 *
 * `configured` is derived from the build-time analytics endpoint during render
 * (not only in useEffect), so the server-rendered HTML and the first client
 * render say the same thing. The earlier version started as "no analytics"
 * and only switched after hydration.
 */
export function PrivacyControls({ showToggle = true }: { showToggle?: boolean }) {
  const [configured] = useState<boolean>(() => analyticsEndpointUrl() !== null);
  const [optedOut, setOptedOut] = useState(false);

  useEffect(() => {
    setOptedOut(isAnalyticsOptedOut());
  }, []);

  return (
    <div className="space-y-3 text-[13px] leading-relaxed text-muted">
      <p>
        <span className="font-medium text-ink">No cookies. No accounts. No patient uploads.</span> Learning progress, bookmarks, the
        default body-map view and the Simple/Advanced preference stay in this browser only (localStorage). Nothing in them is sent
        to a server.
      </p>
      <p>
        {configured ? (
          <>
            This edition sends <span className="font-medium text-ink">anonymous, aggregate usage events</span> (page path, event
            name, content id such as a region, image or lesson id, coarse device type, and a random per-tab session id). It never
            sends free-text answers, search text, IP addresses, fingerprints, names or medical information. Owner visits and automated
            tests are excluded. Data stays in the owner database so that visitor totals and historical usage records are preserved;
            only aggregate counts are reviewed.
          </>
        ) : (
          <>
            <span className="font-medium text-ink">No analytics are installed in this build.</span> No usage events leave your
            browser. A site owner can enable privacy-conscious aggregate counting only by rebuilding with a collector address.
          </>
        )}
      </p>
      {showToggle && configured && (
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded border border-line bg-surface px-3 text-[12.5px] text-ink">
          <input
            type="checkbox"
            checked={optedOut}
            onChange={(e) => {
              setAnalyticsOptOut(e.target.checked);
              setOptedOut(e.target.checked);
            }}
            className="h-4 w-4"
          />
          Do not count my visits in this browser
        </label>
      )}
    </div>
  );
}
