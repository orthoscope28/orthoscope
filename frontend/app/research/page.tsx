"use client";

import Link from "next/link";
import { ArrowUpRight, FlaskConical } from "lucide-react";
import { usePageView } from "@/lib/hooks";

const ATLAS_ENABLED =
  process.env.NEXT_PUBLIC_ATLAS_PREVIEW === "1" || process.env.NEXT_PUBLIC_EDUCATION_STATIC !== "1";

const GROUPS: Array<{
  title: string;
  note: string;
  links: Array<{ href: string; label: string; detail: string }>;
}> = [
  {
    title: "Imaging research workstation",
    note: "The simulated knee MRI exercise and the matched model comparison from version 1.0. All of it uses the synthetic fixture, not patient data.",
    links: [
      { href: "/workspace", label: "Imaging Workspace", detail: "Slice-by-slice viewer for 3 simulated knee MRI exams, model inputs and verified Grad-CAM overlays." },
      { href: "/research/model-comparison", label: "Model comparison", detail: "Attention pooling versus mean pooling on the synthetic fixture, with calibration and paired differences." },
      { href: "/experiments", label: "Experiments", detail: "Stored runs, configurations, training history and exports." },
      { href: "/registry", label: "Model registry", detail: "Registered model versions, tasks and datasets." },
      { href: "/validation", label: "Validation", detail: "TRIPOD+AI-oriented transparency checklist and limitations." },
    ],
  },
  {
    title: "Datasets and documentation",
    note: "What exists, what is licensed, and what is only identified for future integration.",
    links: [
      { href: "/datasets", label: "Dataset Library", detail: "Installed datasets, licence and access terms, integration status." },
      { href: "/docs", label: "Research documentation", detail: "Methodology, installation, deployment, analytics, privacy and security." },
      { href: "/glossary", label: "Glossary", detail: "Short definitions of imaging and machine-learning terms." },
      ...(ATLAS_ENABLED
        ? [{ href: "/atlas", label: "Slice atlas (owner preview)", detail: "Experimental, unreviewed CT and bone-shape previews kept out of public navigation." }]
        : []),
    ],
  },
];

export default function ResearchPage() {
  usePageView("overview");
  return (
    <div className="mx-auto max-w-[1100px]">
      <header className="max-w-3xl">
        <div className="eyebrow">Research</div>
        <h1 className="mt-1.5 font-display text-[30px] font-semibold leading-[1.08] tracking-tight text-ink sm:text-[38px]">
          The research tools, in one quiet corner.
        </h1>
        <p className="mt-2.5 text-[14.5px] leading-relaxed text-muted">
          OrthoScope 2.0 keeps the 1.0 research workstation available and clearly separated from the patient-free teaching images. The model exercise uses a computer-generated knee MRI fixture. It tests the software and the teaching experience, not clinical performance.
        </p>
      </header>

      <div className="mt-7 space-y-8">
        {GROUPS.map((group) => (
          <section key={group.title} aria-labelledby={`group-${group.title}`} className="border-t border-line pt-5">
            <h2 id={`group-${group.title}`} className="font-display text-[22px] font-semibold text-ink">
              {group.title}
            </h2>
            <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">{group.note}</p>
            <ul className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {group.links.map((link) => (
                <li key={link.href} className="border-t border-ink/50 pt-2.5">
                  <Link href={link.href} className="inline-flex min-h-9 items-center gap-1.5 text-[14px] font-semibold text-ink hover:text-accent hover:underline">
                    {link.label} <ArrowUpRight size={13} aria-hidden />
                  </Link>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{link.detail}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="mt-8 flex flex-wrap items-start gap-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
        <FlaskConical size={18} className="mt-0.5 shrink-0 text-teal" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-[18px] font-semibold text-ink">Real images and synthetic data stay apart</h2>
          <p className="mt-1 max-w-3xl text-[12.5px] leading-relaxed text-muted">
            Explore and Compare show real public X-ray, CT and MRI images from Wikimedia Commons. The workspace, experiments and model comparison use a synthetic knee MRI fixture. Heatmaps show which image regions influenced a model score; they are not injury maps. No model here is trained on real patient data and none is externally validated. Nothing is a medical device.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
            <Link href="/explore" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
              Real images in Explore <ArrowUpRight size={12} aria-hidden />
            </Link>
            <Link href="/about#methods" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
              Methods &amp; limitations <ArrowUpRight size={12} aria-hidden />
            </Link>
            <Link href="/feedback" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
              Send feedback <ArrowUpRight size={12} aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
