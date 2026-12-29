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
    intro: "Use the real knee MRI cases, including the ACL tear and the combined ACL, medial meniscus and MCL injury. PCL and LCL tears are taught in the explanation without images in this edition.",
    links: [
      { label: "ACL tear MRI: T1-weighted vs PD", hint: "Compare", href: "/compare?preset=acl-t1-pd" },
      { label: "ACL tear case", hint: "Cases → ACL tear", href: "/cases#acl-tear" },
      { label: "Discoid meniscus case", hint: "Cases → Discoid meniscus", href: "/cases#discoid-meniscus" },
      { label: "MCL, ACL and meniscus tears: four-panel MRI", hint: "Cases → Unhappy triad", href: "/cases#mcl-unhappy-triad" },
      { label: "Knee X-ray with draft bone outlines", hint: "Explore → Knee", href: "/explore?region=knee&image=knee-ap" },
    ],
  },
  fracture_xray_ct: {
    intro: "Compare a tibial plateau fracture on X-ray and CT, then check the structure of a real CT volume. The hip comparison uses two different patients.",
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
      { label: "Whole spine MRI volume", hint: "Explore → Whole spine → MRI volume", href: "/explore?region=spine-mri&volume=mri-spine" },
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
  xray_basics: {
    intro: "Read two real X-rays and notice how dense bone and air create the contrast.",
    links: [
      { label: "Chest X-ray with draft landmark points", hint: "Explore → Chest", href: "/explore?region=chest&image=chest-pa" },
      { label: "Hand X-ray with draft bone outlines", hint: "Explore → Hand", href: "/explore?region=hand&image=hand-dorsoplantar" },
      { label: "Knee AP and lateral comparison", hint: "Compare", href: "/compare?preset=knee-views" },
    ],
  },
  ct_basics: {
    intro: "Scroll a real CT stack, then move the shared crosshair in a three-plane CT volume.",
    links: [
      { label: "Chest CT stack: scroll the slices", hint: "Explore → Chest → CT stack", href: "/explore?region=chest&stack=chest-ct" },
      { label: "Torso CT volume: three planes and window presets", hint: "Explore → Abdomen and pelvis", href: "/explore?region=abdomen-pelvis&volume=ct-torso" },
      { label: "Chest X-ray vs CT", hint: "Compare", href: "/compare?preset=chest-xray-ct" },
    ],
  },
  upper_limb: {
    intro: "Use the draft landmarks to move from the shoulder to the hand.",
    links: [
      { label: "Shoulder Grashey X-ray with draft landmarks", hint: "Explore → Shoulder", href: "/explore?region=shoulder&image=shoulder-grashey" },
      { label: "Elbow AP X-ray with draft landmarks", hint: "Explore → Elbow", href: "/explore?region=elbow&image=elbow-ap" },
      { label: "Wrist X-ray with carpal landmarks", hint: "Explore → Wrist", href: "/explore?region=wrist&image=wrist-dorsoplantar" },
      { label: "Hand X-ray with draft bone outlines", hint: "Explore → Hand", href: "/explore?region=hand&image=hand-dorsoplantar" },
    ],
  },
  lower_limb: {
    intro: "Start at the pelvis, move through the knee and ankle, and finish at the toes.",
    links: [
      { label: "Pelvis AP X-ray with draft landmarks", hint: "Explore → Pelvis", href: "/explore?region=pelvis&image=pelvis-ap" },
      { label: "Knee X-ray with draft bone outlines", hint: "Explore → Knee", href: "/explore?region=knee&image=knee-ap" },
      { label: "Ankle X-ray with draft landmarks", hint: "Explore → Ankle", href: "/explore?region=ankle&image=ankle-frontal" },
      { label: "Foot X-ray with draft landmarks", hint: "Explore → Foot", href: "/explore?region=foot&image=foot-dorsoplantar" },
    ],
  },
  trunk_anatomy: {
    intro: "Link the spine, chest and abdomen across X-ray and CT.",
    links: [
      { label: "Cervical spine lateral X-ray with draft landmarks", hint: "Explore → Cervical spine", href: "/explore?region=cervical-spine&image=cervical-spine-lateral" },
      { label: "Chest X-ray with draft landmark points", hint: "Explore → Chest", href: "/explore?region=chest&image=chest-pa" },
      { label: "Torso CT volume: organs, bones and vessels", hint: "Explore → Abdomen and pelvis", href: "/explore?region=abdomen-pelvis&volume=ct-torso" },
      { label: "Lumbar spine lateral X-ray", hint: "Explore → Lumbar spine", href: "/explore?region=lumbar-spine&image=lumbar-spine-lateral" },
    ],
  },
  head_neck: {
    intro: "Compare the skull on X-ray with the brain on CT and MRI.",
    links: [
      { label: "Modern lateral skull X-ray with draft landmarks", hint: "Explore → Skull", href: "/explore?region=skull&image=skull-modern-lateral" },
      { label: "Brain T1 MRI with draft landmarks", hint: "Explore → Brain", href: "/explore?region=brain&image=brain-mri-t1" },
      { label: "Brain MRI T1 vs T2", hint: "Compare", href: "/compare?preset=brain-mri-t1-t2" },
      { label: "Jaw panoramic radiograph", hint: "Explore → Jaw", href: "/explore?region=jaw&image=jaw-panoramic" },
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
