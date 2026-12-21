import type { CalibrationBin } from "@/lib/api";

export type ChartRow = Record<string, number | string | null>;

/** Merge ROC curves (different FPR grids) into rows for a Recharts LineChart with a shared x axis. */
export function mergeRocSeries(series: Array<{ key: string; fpr: number[]; tpr: number[] }>): ChartRow[] {
  const xs = new Set<number>([0, 1]);
  for (const s of series) for (const x of s.fpr) if (Number.isFinite(x)) xs.add(x);
  const sorted = Array.from(xs).sort((a, b) => a - b);
  return sorted.map((x) => {
    const row: ChartRow = { x };
    for (const s of series) {
      if (!s.fpr || s.fpr.length === 0) {
        row[s.key] = null;
        continue;
      }
      // ROC is a step function: TPR at x = last point with FPR <= x.
      let y = s.tpr[0] ?? null;
      for (let i = 0; i < s.fpr.length; i += 1) {
        if (s.fpr[i] <= x + 1e-9) y = s.tpr[i];
      }
      row[s.key] = y;
    }
    return row;
  });
}

/** Merge precision-recall curves into rows for a Recharts LineChart with recall as x. */
export function mergePrSeries(series: Array<{ key: string; recall: number[]; precision: number[] }>): ChartRow[] {
  const xs = new Set<number>([0, 1]);
  for (const s of series) for (const x of s.recall) if (Number.isFinite(x)) xs.add(x);
  const sorted = Array.from(xs).sort((a, b) => a - b);
  return sorted.map((x) => {
    const row: ChartRow = { x };
    for (const s of series) {
      if (!s.recall || s.recall.length === 0) {
        row[s.key] = null;
        continue;
      }
      let y: number | null = null;
      // Recall arrays are sorted ascending; take precision of the last point with recall <= x.
      let found = false;
      for (let i = 0; i < s.recall.length; i += 1) {
        if (s.recall[i] <= x + 1e-9) {
          y = s.precision[i];
          found = true;
        }
      }
      if (!found) y = s.precision[0] ?? null;
      row[s.key] = y;
    }
    return row;
  });
}

/** Merge calibration bins on shared bin centres; includes an ideal diagonal series "ideal". */
export function mergeCalibrationSeries(series: Array<{ key: string; bins: CalibrationBin[] }>): ChartRow[] {
  const centres = new Set<number>([0, 1]);
  for (const s of series) {
    for (const b of s.bins ?? []) {
      const mid = Number(((b.lo + b.hi) / 2).toFixed(3));
      if (Number.isFinite(mid)) centres.add(mid);
    }
  }
  const sorted = Array.from(centres).sort((a, b) => a - b);
  return sorted.map((x) => {
    const row: ChartRow = { x, ideal: x };
    for (const s of series) {
      const bin = (s.bins ?? []).find((b) => {
        const mid = Number(((b.lo + b.hi) / 2).toFixed(3));
        return Math.abs(mid - x) < 1e-6;
      });
      row[s.key] = bin && bin.count > 0 && bin.observed_frequency !== null ? bin.observed_frequency : null;
    }
    return row;
  });
}

/** Convert a list of labelled series into a wide row array keyed by a shared categorical x (e.g. epoch). */
export function pivotSeries(rows: ChartRow[], xKey: string, series: Array<{ key: string; label: string; value: (row: ChartRow) => number | null }>): ChartRow[] {
  return rows.map((r) => {
    const out: ChartRow = { [xKey]: r[xKey] };
    for (const s of series) out[s.label] = s.value(r);
    return out;
  });
}
