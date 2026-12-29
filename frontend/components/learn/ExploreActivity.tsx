"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { LessonId } from "@/lib/learnProgress";
import { track } from "@/lib/analytics";

interface ActivityLink {
  label: string;
  href: string;
  hint: string;
}

const LINKS: Partial<Record<LessonId, { intro: string; links: ActivityLink[] }>> = {
  shoulder_labrum: {
    intro: "Open the real shoulder MRI variants and the Bankart case. Nothing here is a diagnosis of your own scan.",
    links: [
      { label: "Anterior sublabral recess (normal variant)", hint: "Explore → Shoulder → MRI · coronal PD and T1", href: "/explore?region=shoulder&image=shoulder-mri-sublabral" },
      { label: "Buford complex (normal variant)", hint: "Explore → Shoulder → MRI · axial T1", href: "/explore?region=shoulder&image=shoulder-mri-buford" },
      { label: "Normal variant vs Bankart lesion, side by side", hint: "Compare", href: "/compare?preset=shoulder-labrum-variants" },
      { label: "Anterior shoulder dislocation case", hint: "Cases → Shoulder dislocation", href: "/cases#shoulder-dislocation" },
    ],
  },
  mri_weighting: {
    intro: "Use the two real MRI pairs to check the brightness rule for fluid and fat.",
    links: [
      { label: "Brain MRI: T1-weighted vs T2-weighted", hint: "Compare", href: "/compare?preset=brain-mri-t1-t2" },
      { label: "Knee MRI: T1-weighted vs PD fat-suppressed", hint: "Compare", href: "/compare?preset=knee-mri-sequences" },
      { label: "Baker cyst case", hint: "Cases → Baker cyst", href: "/cases#baker-cyst" },
    ],
  },
  knee_ligaments: {
    intro: "Only an ACL tear and a discoid meniscus have openly licensed images in this edition. PCL, MCL and LCL tears are taught in the explanation without images.",
    links: [
      { label: "ACL tear MRI: T1-weighted vs PD", hint: "Compare", href: "/compare?preset=acl-t1-pd" },
      { label: "ACL tear case", hint: "Cases → ACL tear", href: "/cases#acl-tear" },
      { label: "Discoid meniscus case", hint: "Cases → Discoid meniscus", href: "/cases#discoid-meniscus" },
      { label: "Knee X-ray with draft bone outlines", hint: "Explore → Knee", href: "/explore?region=knee&image=knee-ap" },
    ],
  },
  fracture_xray_ct: {
    intro: "Compare the same fracture on X-ray and CT, then check the structure of a real CT volume.",
    links: [
      { label: "Tibial plateau fracture: X-ray vs CT 3D", hint: "Compare", href: "/compare?preset=tibial-plateau-xray-ct" },
      { label: "Tibial plateau fracture case", hint: "Cases", href: "/cases#tibial-plateau-fracture" },
      { label: "Hip fracture: X-ray vs CT", hint: "Compare · two different patients", href: "/compare?preset=hip-fracture-xray-ct" },
    ],
  },
  volumetric_planes: {
    intro: "Open the real CT volume and move the shared crosshair yourself.",
    links: [
      { label: "Torso CT volume: three planes", hint: "Explore → Abdomen and pelvis → Torso CT", href: "/explore?region=abdomen-pelvis&volume=ct-torso" },
      { label: "Spine MRI volume", hint: "Explore → Spine MRI volume", href: "/explore?region=spine-mri&volume=mri-spine" },
      { label: "Whole-spine MRI case set", hint: "Explore → Lumbar spine", href: "/explore?region=lumbar-spine" },
    ],
  },
  normal_abnormal: {
    intro: "Find the normal variants in Explore, then check your signs of disease in Compare and Cases.",
    links: [
      { label: "Fifth-finger radiograph (nutrient canal)", hint: "Explore → Fingers", href: "/explore?region=fingers&image=finger" },
      { label: "Shoulder axial view (deltoid tuberosity)", hint: "Explore → Shoulder", href: "/explore?region=shoulder&image=shoulder-axial" },
      { label: "Normal knee vs knee osteoarthritis", hint: "Compare", href: "/compare?preset=knee-oa-normal" },
      { label: "Documented cases", hint: "Cases", href: "/cases" },
    ],
  },
};

export function ExploreActivity({ lessonId }: { lessonId: LessonId }) {
  const item = LINKS[lessonId];
  if (!item) return null;
  return (
    <div className="rounded-md border border-line bg-surface p-3.5 sm:p-4">
      <p className="text-[12.5px] leading-relaxed text-muted">{item.intro}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {item.links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            onClick={() => track("workspace_interaction", "learn", { action: "lesson_link", lesson: lessonId, target: link.href.split("?")[0].slice(0, 40) })}
            className="group flex min-h-14 items-start justify-between gap-3 rounded-md border border-line bg-surface2/60 px-3 py-2.5 transition-colors hover:border-teal hover:bg-teal-soft/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
          >
            <span className="min-w-0">
              <span className="block text-[13px] font-medium leading-snug text-ink">{link.label}</span>
              <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-[0.08em] text-faint">{link.hint}</span>
            </span>
            <ArrowUpRight size={14} className="mt-1 shrink-0 text-muted group-hover:text-teal" aria-hidden />
          </Link>
        ))}
      </div>
    </div>
  );
}
