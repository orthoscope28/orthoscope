"use client";

import { useMemo } from "react";
import { clsx } from "clsx";
import type { AnatomyStructure } from "@/lib/api";
import { coverageColor } from "@/components/anatomy/coverage";

export type BodyView = "anterior" | "posterior";

interface Marker {
  id: string;
  x: number;
  y: number;
  views: BodyView[];
  side?: "left" | "right";
}

/**
 * Schematic navigation map. Simple geometric shapes show where each body
 * region sits; it is not an anatomical atlas or a medical reference image.
 */
// Positions are spaced so the 24 px marker buttons do not overlap at the
// narrow desktop sidebar width (WCAG 2.2 target-size minimum).
const MARKERS: Marker[] = [
  { id: "skull", x: 150, y: 36, views: ["anterior", "posterior"] },
  { id: "mandible", x: 150, y: 68, views: ["anterior", "posterior"] },
  { id: "cervical_spine", x: 150, y: 100, views: ["anterior", "posterior"] },
  { id: "thoracic_spine", x: 150, y: 132, views: ["anterior", "posterior"] },
  { id: "sternum", x: 150, y: 172, views: ["anterior"] },
  { id: "ribs", x: 110, y: 184, views: ["anterior"] },
  { id: "scapula", x: 116, y: 142, views: ["posterior"], side: "left" },
  { id: "scapula", x: 184, y: 142, views: ["posterior"], side: "right" },
  { id: "lumbar_spine", x: 150, y: 214, views: ["anterior", "posterior"] },
  { id: "sacrum", x: 150, y: 250, views: ["anterior", "posterior"] },
  { id: "pelvis", x: 192, y: 246, views: ["anterior", "posterior"] },
  { id: "shoulder_joint", x: 96, y: 108, views: ["anterior", "posterior"], side: "left" },
  { id: "shoulder_joint", x: 204, y: 108, views: ["anterior", "posterior"], side: "right" },
  { id: "humerus", x: 84, y: 156, views: ["anterior", "posterior"], side: "left" },
  { id: "humerus", x: 216, y: 156, views: ["anterior", "posterior"], side: "right" },
  { id: "elbow_joint", x: 82, y: 212, views: ["anterior", "posterior"], side: "left" },
  { id: "elbow_joint", x: 218, y: 212, views: ["anterior", "posterior"], side: "right" },
  { id: "wrist", x: 87, y: 284, views: ["anterior", "posterior"], side: "left" },
  { id: "wrist", x: 213, y: 284, views: ["anterior", "posterior"], side: "right" },
  { id: "hand", x: 87, y: 318, views: ["anterior", "posterior"], side: "left" },
  { id: "hand", x: 213, y: 318, views: ["anterior", "posterior"], side: "right" },
  { id: "hip_joint", x: 124, y: 292, views: ["anterior", "posterior"], side: "left" },
  { id: "hip_joint", x: 176, y: 292, views: ["anterior", "posterior"], side: "right" },
  { id: "femur", x: 130, y: 340, views: ["anterior", "posterior"], side: "left" },
  { id: "femur", x: 170, y: 340, views: ["anterior", "posterior"], side: "right" },
  { id: "knee_joint", x: 130, y: 418, views: ["anterior", "posterior"], side: "left" },
  { id: "knee_joint", x: 170, y: 418, views: ["anterior", "posterior"], side: "right" },
  { id: "tibia", x: 130, y: 470, views: ["anterior", "posterior"], side: "left" },
  { id: "tibia", x: 170, y: 470, views: ["anterior", "posterior"], side: "right" },
  { id: "ankle_joint", x: 130, y: 506, views: ["anterior", "posterior"], side: "left" },
  { id: "ankle_joint", x: 170, y: 506, views: ["anterior", "posterior"], side: "right" },
  { id: "foot", x: 126, y: 540, views: ["anterior", "posterior"], side: "left" },
  { id: "foot", x: 174, y: 540, views: ["anterior", "posterior"], side: "right" },
];

const VIEW_W = 300;
const VIEW_H = 560;

export function BodyMap({
  structures,
  selectedId,
  onSelect,
  view,
  regionFilter,
}: {
  structures: AnatomyStructure[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  view: BodyView;
  regionFilter: string;
}) {
  const byId = useMemo(() => new Map(structures.map((s) => [s.id, s])), [structures]);
  const selected = selectedId ? byId.get(selectedId) : undefined;
  const activeRegion = selected?.region ?? (regionFilter !== "all" ? regionFilter : null);

  const markers = MARKERS.filter((m) => m.views.includes(view) && byId.has(m.id));
  const regionStroke = (region: string) => (activeRegion === region ? "var(--teal)" : "var(--border-strong)");
  const regionFill = (region: string) => (activeRegion === region ? "var(--teal-soft)" : "var(--surface-3)");
  const regionWidth = (region: string) => (activeRegion === region ? 1.6 : 1);
  const dim = (region: string) => (regionFilter !== "all" && regionFilter !== region ? 0.4 : 1);

  return (
    <div className="relative mx-auto w-full max-w-[320px]" style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }}>
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        className="absolute inset-0 h-full w-full"
        role="img"
        aria-label={`Schematic body map, ${view} view. Region shapes are simplified and are not an anatomical atlas.`}
      >
        {/* lower extremities: pelvis, legs, feet */}
        <g style={{ opacity: dim("lower_extremity") }}>
          <path d="M 110 240 L 190 240 L 180 274 Q 150 292 120 274 Z" fill={regionFill("lower_extremity")} stroke={regionStroke("lower_extremity")} strokeWidth={regionWidth("lower_extremity")} />
          <rect x="118" y="282" width="24" height="134" rx="11" fill={regionFill("lower_extremity")} stroke={regionStroke("lower_extremity")} strokeWidth={regionWidth("lower_extremity")} />
          <rect x="158" y="282" width="24" height="131" rx="11" fill={regionFill("lower_extremity")} stroke={regionStroke("lower_extremity")} strokeWidth={regionWidth("lower_extremity")} />
          <rect x="120" y="422" width="20" height="96" rx="9" fill={regionFill("lower_extremity")} stroke={regionStroke("lower_extremity")} strokeWidth={regionWidth("lower_extremity")} />
          <rect x="160" y="422" width="20" height="96" rx="9" fill={regionFill("lower_extremity")} stroke={regionStroke("lower_extremity")} strokeWidth={regionWidth("lower_extremity")} />
          <ellipse cx="124" cy="538" rx="20" ry="9" fill={regionFill("lower_extremity")} stroke={regionStroke("lower_extremity")} strokeWidth={regionWidth("lower_extremity")} />
          <ellipse cx="176" cy="538" rx="20" ry="9" fill={regionFill("lower_extremity")} stroke={regionStroke("lower_extremity")} strokeWidth={regionWidth("lower_extremity")} />
          {view === "anterior" && (
            <>
              <circle cx="130" cy="418" r="5" fill="var(--surface)" stroke={regionStroke("lower_extremity")} strokeWidth="1" />
              <circle cx="170" cy="418" r="5" fill="var(--surface)" stroke={regionStroke("lower_extremity")} strokeWidth="1" />
            </>
          )}
        </g>

        {/* upper extremities: arms and hands */}
        <g style={{ opacity: dim("upper_extremity") }}>
          <rect x="80" y="106" width="20" height="96" rx="9" fill={regionFill("upper_extremity")} stroke={regionStroke("upper_extremity")} strokeWidth={regionWidth("upper_extremity")} />
          <rect x="78" y="200" width="18" height="88" rx="8" fill={regionFill("upper_extremity")} stroke={regionStroke("upper_extremity")} strokeWidth={regionWidth("upper_extremity")} />
          <ellipse cx="87" cy="304" rx="10" ry="15" fill={regionFill("upper_extremity")} stroke={regionStroke("upper_extremity")} strokeWidth={regionWidth("upper_extremity")} />
          <rect x="200" y="106" width="20" height="96" rx="9" fill={regionFill("upper_extremity")} stroke={regionStroke("upper_extremity")} strokeWidth={regionWidth("upper_extremity")} />
          <rect x="204" y="200" width="18" height="88" rx="8" fill={regionFill("upper_extremity")} stroke={regionStroke("upper_extremity")} strokeWidth={regionWidth("upper_extremity")} />
          <ellipse cx="213" cy="304" rx="10" ry="15" fill={regionFill("upper_extremity")} stroke={regionStroke("upper_extremity")} strokeWidth={regionWidth("upper_extremity")} />
        </g>

        {/* axial skeleton: skull, jaw, neck, torso, spine, ribs or scapulae */}
        <g style={{ opacity: dim("axial_skeleton") }}>
          <ellipse cx="150" cy="36" rx="22" ry="29" fill={regionFill("axial_skeleton")} stroke={regionStroke("axial_skeleton")} strokeWidth={regionWidth("axial_skeleton")} />
          <path d="M 133 56 Q 150 82 167 56" fill="none" stroke={regionStroke("axial_skeleton")} strokeWidth="1.4" />
          <rect x="139" y="62" width="22" height="22" fill={regionFill("axial_skeleton")} stroke={regionStroke("axial_skeleton")} strokeWidth={regionWidth("axial_skeleton")} />
          <path d="M 106 106 Q 150 92 194 106 L 190 240 L 110 240 Z" fill={regionFill("axial_skeleton")} stroke={regionStroke("axial_skeleton")} strokeWidth={regionWidth("axial_skeleton")} />
          <rect x="144" y="84" width="12" height="150" rx="5" fill="var(--surface)" stroke={regionStroke("axial_skeleton")} strokeWidth="1.1" />
          <path d="M 150 112 L 106 106 M 150 112 L 194 106" fill="none" stroke={regionStroke("axial_skeleton")} strokeWidth="1.4" strokeLinecap="round" />
          {view === "anterior" ? (
            <>
              <rect x="147" y="138" width="6" height="50" rx="3" fill="var(--surface)" stroke={regionStroke("axial_skeleton")} strokeWidth="1" />
              {[0, 1, 2, 3].map((i) => (
                <path
                  key={i}
                  d={`M ${124 - i * 2} ${140 + i * 16} Q 150 ${130 + i * 16} ${176 + i * 2} ${140 + i * 16}`}
                  fill="none"
                  stroke={regionStroke("axial_skeleton")}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              ))}
            </>
          ) : (
            <>
              <path d="M 110 116 L 136 126 L 122 164 Z" fill="var(--surface)" stroke={regionStroke("axial_skeleton")} strokeWidth="1.1" />
              <path d="M 190 116 L 164 126 L 178 164 Z" fill="var(--surface)" stroke={regionStroke("axial_skeleton")} strokeWidth="1.1" />
              {[0, 1, 2, 3, 4].map((i) => (
                <line key={i} x1="150" y1={130 + i * 14} x2="150" y2={136 + i * 14} stroke={regionStroke("axial_skeleton")} strokeWidth="3" strokeLinecap="round" />
              ))}
            </>
          )}
        </g>

        <text x="10" y="552" fontSize="9" fill="var(--text-faint)" style={{ letterSpacing: "0.12em" }}>
          {view.toUpperCase()} · SCHEMATIC
        </text>
      </svg>

      {/* Marker buttons. Native buttons keep pointer, keyboard and screen-reader support. */}
      {markers.map((m) => {
        const s = byId.get(m.id);
        if (!s) return null;
        const isSelected = selectedId === m.id;
        const color = coverageColor(s.coverage?.status ?? "anatomy_reference_only");
        const outsideFilter = regionFilter !== "all" && regionFilter !== s.region;
        const size = isSelected ? 16 : 10;
        const label = `${s.name}${m.side ? ` (${m.side})` : ""} — ${s.coverage?.label ?? "coverage unknown"}`;
        return (
          <button
            key={`${m.id}-${m.side ?? "mid"}-${m.x}-${m.y}`}
            type="button"
            onClick={() => onSelect(m.id)}
            aria-label={label}
            aria-pressed={isSelected}
            title={label}
            className={clsx(
              "absolute z-10 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full",
              outsideFilter ? "opacity-30" : "opacity-100",
            )}
            style={{ left: `${(m.x / VIEW_W) * 100}%`, top: `${(m.y / VIEW_H) * 100}%` }}
          >
            <span
              aria-hidden
              className="block rounded-full"
              style={{
                width: size,
                height: size,
                background: color,
                border: isSelected ? "2px solid var(--text)" : "1.5px solid var(--surface)",
                boxShadow: isSelected ? "0 0 0 4px color-mix(in srgb, var(--teal) 30%, transparent)" : "0 0 0 1px color-mix(in srgb, var(--text) 18%, transparent)",
              }}
            />
          </button>
        );
      })}
    </div>
  );
}
