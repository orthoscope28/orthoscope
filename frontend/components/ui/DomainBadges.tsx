import { clsx } from "clsx";
import { CircleDashed, Clock, FlaskConical, ScanEye } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { labelName, planeName } from "@/lib/labels";

export function LabelChip({ label, positive, showNegative = false, size = "sm" }: { label: string; positive?: boolean; showNegative?: boolean; size?: "sm" | "xs" }) {
  if (positive === false && !showNegative) return null;
  const tone = label === "abnormal" ? "blue" : label === "acl" ? "teal" : "amber";
  const dot = label === "abnormal" ? "bg-accent" : label === "acl" ? "bg-teal" : "bg-warn";
  const active = positive !== false;
  return (
    <Badge tone={active ? tone : "neutral"} className={clsx(!active && "opacity-70", size === "xs" && "px-1.5 py-0 text-[10px]")}>
      <span className={clsx("inline-block h-1.5 w-1.5 rounded-full", active ? dot : "bg-faint")} aria-hidden />
      {labelName(label)}
      {active ? "" : " −"}
    </Badge>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { tone: "green" | "blue" | "amber" | "red" | "neutral"; label: string }> = {
    completed: { tone: "green", label: "Completed" },
    running: { tone: "blue", label: "Running" },
    queued: { tone: "neutral", label: "Queued" },
    failed: { tone: "red", label: "Failed" },
    trained: { tone: "green", label: "Trained" },
    available: { tone: "green", label: "Available" },
    not_available: { tone: "neutral", label: "Not available" },
    error: { tone: "red", label: "Error" },
    addressed: { tone: "green", label: "Addressed" },
    partial: { tone: "amber", label: "Partial" },
    missing: { tone: "red", label: "Missing" },
    not_applicable: { tone: "neutral", label: "Not applicable" },
    complete: { tone: "green", label: "Complete" },
  };
  const cfg = map[status] ?? { tone: "neutral" as const, label: status };
  return (
    <Badge tone={cfg.tone}>
      {status === "queued" ? <Clock size={11} aria-hidden /> : status === "running" ? <CircleDashed size={11} aria-hidden /> : <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {cfg.label}
    </Badge>
  );
}

export function OutcomeBadge({ outcome, long = false }: { outcome: string; long?: boolean }) {
  const map: Record<string, { tone: "green" | "teal" | "amber" | "red" | "neutral"; label: string }> = {
    TP: { tone: "green", label: "True positive" },
    TN: { tone: "neutral", label: "True negative" },
    FP: { tone: "amber", label: "False positive" },
    FN: { tone: "red", label: "False negative" },
  };
  const cfg = map[outcome] ?? { tone: "neutral" as const, label: outcome };
  return <Badge tone={cfg.tone}>{long ? cfg.label : outcome}</Badge>;
}

export function SyntheticBadge({ synthetic }: { synthetic: boolean }) {
  return synthetic ? (
    <Badge tone="amber" title="Computer-generated development fixture. Not patient data and not clinical evidence.">
      <FlaskConical size={11} aria-hidden /> Synthetic fixture
    </Badge>
  ) : (
    <Badge tone="teal" title="Restricted real research dataset">
      <ScanEye size={11} aria-hidden /> Real research data
    </Badge>
  );
}

export function SplitBadge({ split }: { split: string }) {
  return <Badge tone="neutral" className="font-mono">{split}</Badge>;
}

export function PlaneChip({ plane, sliceCount, missing }: { plane: string; sliceCount?: number | null; missing?: boolean }) {
  return (
    <Badge tone={missing ? "amber" : "neutral"} title={missing ? `${planeName(plane)} plane is missing for this exam` : undefined}>
      {planeName(plane)}
      {typeof sliceCount === "number" && sliceCount > 0 ? <span className="tnum font-mono text-[10px] opacity-80">{sliceCount}</span> : missing ? "missing" : null}
    </Badge>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const tone = severity === "error" ? "red" : severity === "warning" ? "amber" : "neutral";
  return <Badge tone={tone}>{severity}</Badge>;
}
