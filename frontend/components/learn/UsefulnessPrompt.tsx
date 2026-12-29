"use client";

import { useEffect, useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import clsx from "clsx";
import { track, type AnalyticsSurface } from "@/lib/analytics";

interface UsefulnessPromptProps {
  context: "lesson" | "case" | "compare" | "volume";
  id: string;
  surface: AnalyticsSurface;
  prompt?: string;
}

/**
 * Optional, unobtrusive usefulness question shown after a meaningful
 * educational interaction. The answer stays in this browser to avoid asking
 * again, and only an anonymous aggregate counter (context + yes/no) is sent.
 * "Not now" hides the prompt without sending anything.
 */
export default function UsefulnessPrompt({ context, id, surface, prompt }: UsefulnessPromptProps) {
  const key = `orthoscope-useful-${context}-${id}`;
  const [answer, setAnswer] = useState<"yes" | "no" | "later" | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(key);
      if (saved === "yes" || saved === "no" || saved === "later") setAnswer(saved);
    } catch {
      /* storage may be blocked */
    }
    setReady(true);
  }, [key]);

  if (!ready || answer) return null;

  const respond = (choice: "yes" | "no" | "later") => {
    setAnswer(choice);
    try {
      window.localStorage.setItem(key, choice);
    } catch {
      /* storage may be blocked */
    }
    if (choice !== "later") {
      track("usefulness_answered", surface, { context, item: id, useful: choice === "yes" ? 1 : 0 }, { engaged: true });
    }
  };

  return (
    <section
      aria-label="Optional usefulness question"
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-md border border-line bg-surface2/50 px-3.5 py-2.5"
    >
      <p className="text-[12px] leading-snug text-muted">
        {prompt ?? "Was this useful?"} <span className="text-faint">Optional, anonymous.</span>
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => respond("yes")}
          className={clsx(
            "inline-flex min-h-9 items-center gap-1.5 rounded border border-line bg-surface px-2.5 text-[11.5px] font-medium text-ink hover:border-teal hover:bg-teal-soft/50",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
          )}
        >
          <ThumbsUp size={12} aria-hidden /> Yes
        </button>
        <button
          type="button"
          onClick={() => respond("no")}
          className="inline-flex min-h-9 items-center gap-1.5 rounded border border-line bg-surface px-2.5 text-[11.5px] font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          <ThumbsDown size={12} aria-hidden /> No
        </button>
        <button
          type="button"
          onClick={() => respond("later")}
          className="inline-flex min-h-9 items-center rounded px-2 text-[11.5px] font-medium text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
