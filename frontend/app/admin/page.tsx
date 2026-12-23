"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { Callout } from "@/components/ui/Callout";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { Field, SelectInput, TextInput } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { EmptyState, LoadingBlock } from "@/components/ui/States";
import { AXIS_LINE, AXIS_TICK, CHART_COLORS, ChartBox, ChartTooltip, GRID_PROPS } from "@/components/charts/ChartKit";
import {
  ApiError,
  downloadOwnerExport,
  getOwnerToken,
  ownerFetch,
  setOwnerToken,
} from "@/lib/api";
import type { OwnerAnalyticsResponse, OwnerFeedbackItem, OwnerFeedbackResponse } from "@/lib/api";
import { fmtDateTime, fmtInt } from "@/lib/format";
import { isAnalyticsOptedOut, setAnalyticsOptOut } from "@/lib/analytics";

type OwnerAnalyticsWithFunnel = OwnerAnalyticsResponse & {
  funnel?: Array<{ step: string; label: string; sessions: number; share_of_sessions: number | null }>;
  activity?: Record<string, number>;
  definitions?: Record<string, string>;
};

const ACTIVITY_LABELS: Array<[string, string]> = [
  ["image_rendered", "Images rendered"],
  ["view_changed", "View changes"],
  ["overlay_rendered", "Overlays rendered"],
  ["comparison_opened", "Comparisons opened"],
  ["exercise_answered", "Exercises answered"],
  ["exercise_completed", "Exercises completed"],
  ["lesson_completed", "Lessons completed"],
  ["first_image_rendered", "First image rendered"],
  ["first_slice_changed", "First slice changed"],
  ["verified_overlay_viewed", "Verified overlay viewed"],
  ["tour_started", "Tours started"],
  ["tour_completed", "Tours completed"],
  ["tour_exited", "Tours exited"],
  ["step_performed", "Tour steps performed"],
  ["step_skipped", "Tour steps skipped"],
  ["downloads", "Exports and downloads"],
  ["feedback_received", "Feedback received"],
];

const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "received", label: "Received" },
  { value: "under_review", label: "Under review" },
  { value: "implemented", label: "Implemented" },
  { value: "declined", label: "Declined" },
];

const CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "usability", label: "Usability" },
  { value: "scientific", label: "Scientific / technical" },
  { value: "evaluation", label: "Research or educational use" },
  { value: "feature", label: "Feature request" },
  { value: "application", label: "Application / collaboration" },
  { value: "other", label: "Other" },
];

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function errorText(err: unknown): { message: string; code: string | null } {
  if (err instanceof ApiError) return { message: err.message, code: err.code };
  if (err instanceof Error) return { message: err.message, code: null };
  return { message: "Unexpected error.", code: null };
}

function Stat({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="bg-surface px-4 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">{label}</div>
      <div className="tnum mt-1 font-mono text-xl font-semibold leading-none text-ink">{typeof value === "number" ? fmtInt(value) : value}</div>
      {hint && <div className="mt-1.5 text-[11px] leading-snug text-muted">{hint}</div>}
    </div>
  );
}

function HBarList({ rows, empty }: { rows: Array<{ label: string; value: number }>; empty: string }) {
  if (rows.length === 0) return <p className="text-[13px] text-muted">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-1.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 text-[13px]">
          <div className="min-w-0">
            <div className="truncate text-ink" title={r.label}>
              {r.label}
            </div>
            <div className="mt-1 h-1 w-full bg-surface3" aria-hidden>
              <div className="h-1 bg-teal" style={{ width: `${Math.max(2, Math.round((r.value / max) * 100))}%` }} />
            </div>
          </div>
          <span className="tnum font-mono text-xs text-ink">{fmtInt(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}

export default function OwnerConsolePage() {
  /* ----------------------------- token gate ----------------------------- */
  const [tokenInput, setTokenInput] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [tokenReady, setTokenReady] = useState(false);
  const [excludeOwnVisits, setExcludeOwnVisits] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  useEffect(() => {
    setToken(getOwnerToken());
    setTokenReady(true);
    setExcludeOwnVisits(isAnalyticsOptedOut());
  }, []);

  const unlock = (e: React.FormEvent) => {
    e.preventDefault();
    const t = tokenInput.trim();
    if (!t) return;
    setOwnerToken(t);
    setToken(t);
    setTokenInput("");
  };

  const signOut = () => {
    setOwnerToken(null);
    setToken(null);
    setAnalytics(null);
    setFeedback(null);
    setAnalyticsError(null);
    setFeedbackError(null);
    setAuthBlocked(null);
  };

  /* ----------------------------- shared state ----------------------------- */
  const [tab, setTab] = useState("analytics");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const rangeQuery = useMemo(() => {
    const p = new URLSearchParams();
    if (fromDate) p.set("from", fromDate);
    if (toDate) p.set("to", toDate);
    return p.toString();
  }, [fromDate, toDate]);

  /* ----------------------------- analytics ----------------------------- */
  const [analytics, setAnalytics] = useState<OwnerAnalyticsWithFunnel | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<{ message: string; code: string | null } | null>(null);
  const [authBlocked, setAuthBlocked] = useState<{ message: string; code: string | null } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const authBlockedRef = useRef(false);

  const loadAnalytics = useCallback(async () => {
    if (!token) return;
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const qs = rangeQuery ? `?${rangeQuery}` : "";
      const res = await ownerFetch<OwnerAnalyticsWithFunnel>(`/api/owner/analytics${qs}`, token);
      setAnalytics(res);
      authBlockedRef.current = false;
      setAuthBlocked(null);
    } catch (err: unknown) {
      const e = errorText(err);
      setAnalyticsError(e);
      if (e.code === "owner_token_not_configured" || e.code === "owner_access_required" || e.code === "research_access_required") {
        authBlockedRef.current = true;
        setAuthBlocked(e);
      }
    } finally {
      setAnalyticsLoading(false);
    }
  }, [token, rangeQuery]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics, reloadNonce]);

  // Keep "Active sessions (5 min)" current while the owner watches the analytics tab.
  useEffect(() => {
    if (!token || !autoRefresh || authBlocked || tab !== "analytics") return;
    const id = window.setInterval(() => setReloadNonce((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, [token, autoRefresh, authBlocked, tab]);

  /* ----------------------------- feedback ----------------------------- */
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [feedback, setFeedback] = useState<OwnerFeedbackResponse | null>(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState<{ message: string; code: string | null } | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [feedbackNonce, setFeedbackNonce] = useState(0);

  const loadFeedback = useCallback(async () => {
    if (!token || authBlockedRef.current) return;
    setFeedbackLoading(true);
    setFeedbackError(null);
    try {
      const p = new URLSearchParams();
      if (statusFilter !== "all") p.set("status", statusFilter);
      if (categoryFilter !== "all") p.set("category", categoryFilter);
      p.set("limit", "200");
      const res = await ownerFetch<OwnerFeedbackResponse>(`/api/owner/feedback?${p.toString()}`, token);
      setFeedback(res);
    } catch (err: unknown) {
      const e = errorText(err);
      setFeedbackError(e);
      if (e.code === "owner_token_not_configured" || e.code === "owner_access_required") {
        authBlockedRef.current = true;
        setAuthBlocked(e);
      }
    } finally {
      setFeedbackLoading(false);
    }
  }, [token, statusFilter, categoryFilter]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback, feedbackNonce]);

  const patchStatus = async (item: OwnerFeedbackItem, status: string) => {
    if (!token) return;
    setUpdatingId(item.id);
    setUpdateError(null);
    try {
      const updated = await ownerFetch<OwnerFeedbackItem>(`/api/owner/feedback/${item.id}`, token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setFeedback((prev) => {
        if (!prev) return prev;
        if (statusFilter !== "all" && status !== statusFilter) {
          return { items: prev.items.filter((x) => x.id !== item.id), total: Math.max(0, prev.total - 1) };
        }
        return { ...prev, items: prev.items.map((x) => (x.id === item.id ? { ...x, ...(updated ?? {}), status } : x)) };
      });
    } catch (err: unknown) {
      const e = errorText(err);
      setUpdateError(`Feedback #${item.id} was not updated: ${e.message}`);
    } finally {
      setUpdatingId(null);
    }
  };

  /* ----------------------------- exports ----------------------------- */
  const runExport = async (kind: "analytics_csv" | "analytics_json" | "events_csv" | "feedback_csv" | "feedback_json") => {
    if (!token) return;
    setExportError(null);
    setExporting(kind);
    try {
      const qs = rangeQuery ? `&${rangeQuery}` : "";
      let path = "";
      let fallback = "orthoscope_export";
      if (kind === "analytics_csv") {
        path = `/api/owner/analytics/export?format=csv${qs}`;
        fallback = "orthoscope_analytics.csv";
      } else if (kind === "analytics_json") {
        path = `/api/owner/analytics/export?format=json${qs}`;
        fallback = "orthoscope_analytics.json";
      } else if (kind === "events_csv") {
        path = `/api/owner/events/export?format=csv${qs}`;
        fallback = "orthoscope_events.csv";
      } else if (kind === "feedback_csv") {
        const p = new URLSearchParams({ format: "csv" });
        if (statusFilter !== "all") p.set("status", statusFilter);
        path = `/api/owner/feedback/export?${p.toString()}`;
        fallback = "orthoscope_feedback.csv";
      } else {
        const p = new URLSearchParams({ format: "json" });
        if (statusFilter !== "all") p.set("status", statusFilter);
        path = `/api/owner/feedback/export?${p.toString()}`;
        fallback = "orthoscope_feedback.json";
      }
      await downloadOwnerExport(path, token, fallback);
    } catch (err: unknown) {
      const e = errorText(err);
      setExportError(`Export failed: ${e.message}`);
    } finally {
      setExporting(null);
    }
  };

  /* ----------------------------- range shortcuts ----------------------------- */
  const setRange = (days: number | null) => {
    if (days === null) {
      setFromDate("");
      setToDate("");
      return;
    }
    const now = new Date();
    const start = new Date(now.getTime() - (days - 1) * 86400000);
    setFromDate(isoDate(start));
    setToDate(isoDate(now));
  };

  const dailyData = useMemo(
    () => (analytics?.daily ?? []).map((d) => ({ date: d.date.slice(5), full: d.date, page_views: d.page_views, sessions: d.sessions })),
    [analytics],
  );
  const eventRows = useMemo(
    () =>
      Object.entries(analytics?.by_event ?? {})
        .sort((a, b) => b[1] - a[1])
        .map(([label, value]) => ({ label, value })),
    [analytics],
  );

  const authed = Boolean(token) && !authBlocked;

  return (
    <div>
      <PageHeader
        eyebrow="Private · not indexed"
        title="Owner console"
        subtitle="Owner-only usage analytics and feedback review. Access needs the server-side owner token (ORTHOSCOPE_OWNER_TOKEN). Nothing on this page is public or searchable."
      />

      {!tokenReady ? (
        <div className="h-24 rounded border border-line bg-surface px-4 py-3">
          <LoadingBlock rows={2} />
        </div>
      ) : !token ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <Panel title="Unlock owner console">
              <form onSubmit={unlock} className="space-y-4">
                <Field
                  label="Owner token"
                  htmlFor="owner-token"
                  hint="Kept only in this browser tab (sessionStorage). It is sent as the X-Owner-Token header and is cleared when the tab closes."
                >
                  <TextInput
                    id="owner-token"
                    type="password"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste the token set in ORTHOSCOPE_OWNER_TOKEN"
                    autoComplete="off"
                    required
                  />
                </Field>
                <Button type="submit" variant="primary" disabled={!tokenInput.trim()}>
                  Unlock
                </Button>
              </form>
            </Panel>
          </div>
          <div className="lg:col-span-6">
            <Panel title="How owner access works">
              <ul className="space-y-2 text-[13px] leading-relaxed text-ink">
                <li className="border-l-2 border-line-strong pl-3">The server must be started with <code className="font-mono text-[12px]">ORTHOSCOPE_OWNER_TOKEN</code> set. Without it, every owner route answers 403 <code className="font-mono text-[12px]">owner_token_not_configured</code>.</li>
                <li className="border-l-2 border-line-strong pl-3">There is no default password and no localhost bypass. The research token is not accepted here.</li>
                <li className="border-l-2 border-line-strong pl-3">Analytics and feedback are stored in the server SQLite database, so they survive restarts.</li>
                <li className="border-l-2 border-line-strong pl-3">Public visitors never see this page, individual feedback, or the raw event list.</li>
              </ul>
            </Panel>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {authBlocked && (
            <Callout tone="danger" title="Owner access was refused">
              <p>{authBlocked.message}</p>
              {authBlocked.code === "owner_token_not_configured" ? (
                <p className="mt-1.5">
                  Set <code className="font-mono text-[12px]">ORTHOSCOPE_OWNER_TOKEN</code> in the server environment, restart the API, then unlock again with that token.
                </p>
              ) : (
                <p className="mt-1.5">The saved token did not match. Clear it and try again.</p>
              )}
              {authBlocked.code && <p className="mt-1 font-mono text-[11px] text-muted">code: {authBlocked.code}</p>}
              <p className="mt-2">
                <Button size="sm" variant="secondary" onClick={signOut}>
                  Clear saved token
                </Button>
              </p>
            </Callout>
          )}

          {!authBlocked && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3 border-y border-line py-3">
                <SegmentedTabs
                  ariaLabel="Owner console sections"
                  value={tab}
                  onChange={setTab}
                  tabs={[
                    { id: "analytics", label: "Usage analytics" },
                    { id: "feedback", label: "Feedback inbox", count: feedback?.total },
                  ]}
                />
                <div className="flex flex-wrap items-end gap-2">
                  {tab === "analytics" && (
                    <>
                      <div>
                        <label htmlFor="range-from" className="block text-[11px] font-semibold text-muted">From</label>
                        <TextInput id="range-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-[150px]" />
                      </div>
                      <div>
                        <label htmlFor="range-to" className="block text-[11px] font-semibold text-muted">To</label>
                        <TextInput id="range-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-[150px]" />
                      </div>
                      <div className="flex flex-wrap gap-1.5 pb-0.5">
                        <button type="button" onClick={() => setRange(7)} className="rounded border border-line px-2 py-1 text-xs text-muted hover:text-ink">7 days</button>
                        <button type="button" onClick={() => setRange(30)} className="rounded border border-line px-2 py-1 text-xs text-muted hover:text-ink">30 days</button>
                        <button type="button" onClick={() => setRange(null)} className="rounded border border-line px-2 py-1 text-xs text-muted hover:text-ink">All time</button>
                        <button type="button" onClick={() => setReloadNonce((n) => n + 1)} className="rounded border border-line px-2 py-1 text-xs text-muted hover:text-ink">Refresh</button>
                      </div>
                    </>
                  )}
                  <label
                    className="inline-flex cursor-pointer items-center gap-1.5 pb-1 text-[12px] text-muted"
                    title="Reload analytics every 60 seconds while this tab is open."
                  >
                    <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} className="h-3.5 w-3.5" />
                    Auto-refresh (60 s)
                  </label>
                  <label
                    className="inline-flex cursor-pointer items-center gap-1.5 pb-1 text-[12px] text-muted"
                    title="Stops this browser from sending analytics events. Stored in this browser only."
                  >
                    <input
                      type="checkbox"
                      checked={excludeOwnVisits}
                      onChange={(e) => {
                        setExcludeOwnVisits(e.target.checked);
                        setAnalyticsOptOut(e.target.checked);
                      }}
                      className="h-3.5 w-3.5"
                    />
                    Exclude my visits
                  </label>
                  <Button size="sm" variant="ghost" onClick={signOut}>
                    Sign out
                  </Button>
                </div>
              </div>

              {exportError && (
                <div role="alert" className="rounded border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-[13px]">
                  {exportError}
                </div>
              )}

              {tab === "analytics" && (
                <section aria-label="Usage analytics" className="space-y-5">
                  {analyticsLoading && !analytics && (
                    <div className="h-40 rounded border border-line bg-surface px-4 py-3">
                      <LoadingBlock rows={4} />
                    </div>
                  )}
                  {analyticsError && !authBlocked && (
                    <div role="alert" className="rounded border border-danger/40 bg-danger-soft px-3.5 py-3 text-[13px]">
                      <div className="font-semibold">Analytics could not be loaded</div>
                      <div className="mt-0.5">{analyticsError.message}</div>
                      {analyticsError.code && <div className="mt-1 font-mono text-[11px] text-muted">code: {analyticsError.code}</div>}
                    </div>
                  )}

                  {analytics && (
                    <>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="max-w-3xl text-[12px] leading-relaxed text-muted">{analytics.note}</p>
                        <span className="font-mono text-[11px] text-faint">
                          range {analytics.range.from} → {analytics.range.to}
                          {analyticsLoading ? " · refreshing…" : ""}
                        </span>
                      </div>

                      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded border border-line bg-line sm:grid-cols-4">
                        <Stat label="Page views" value={analytics.totals.page_views} hint="One page load = one view. Includes reloads." />
                        <Stat label="Anonymous sessions" value={analytics.totals.distinct_sessions} hint="One browser tab with activity. Not verified people." />
                        <Stat label="Active sessions (5 min)" value={analytics.totals.active_sessions_5m} hint="Sessions with an event in the last five minutes." />
                        <Stat label="Engaged sessions" value={analytics.totals.engaged_sessions} hint="4+ events, 30 s+ activity, or a marked engagement event." />
                        <Stat label="Hands-on tours started" value={analytics.totals.tour_sessions_started} hint="Sessions that started the versioned hands-on walkthrough." />
                        <Stat label="Hands-on tours completed" value={analytics.totals.tour_sessions_completed} hint={`Sessions that performed the tour and answered its quiz. Retired pre-beta demo completions: ${fmtInt(analytics.totals.legacy_demo_sessions_completed)}.`} />
                        <Stat label="Downloads" value={analytics.totals.downloads} hint="Successful research export downloads." />
                        <Stat label="Feedback received" value={analytics.totals.feedback_count} hint="Submissions in this date range." />
                        <Stat label="Events recorded" value={analytics.totals.events_total} hint="All accepted, de-duplicated events." />
                      </dl>

                      {analytics.funnel && analytics.funnel.length > 0 && (
                        <div className="grid gap-5 xl:grid-cols-12">
                          <Panel
                            className="xl:col-span-7"
                            title="Visitor funnel"
                            subtitle="Seven stages: demo opened → first image rendered → first slice changed → lesson exercise completed → verified overlay viewed → comparison opened → hands-on tour completed. Each stage counts anonymous browser-tab sessions with at least one qualifying event in this range. Stages are not required to happen in order, and these are sessions, not verified people."
                            padded={false}
                          >
                            <div className="scroll-thin overflow-x-auto">
                              <table className="w-full min-w-[420px] border-collapse text-left text-[12.5px]">
                                <thead className="bg-surface2 font-mono text-[10px] uppercase tracking-wide text-faint">
                                  <tr>
                                    <th scope="col" className="px-4 py-2 font-semibold">Stage</th>
                                    <th scope="col" className="px-4 py-2 text-right font-semibold">Sessions</th>
                                    <th scope="col" className="px-4 py-2 text-right font-semibold">Share of sessions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {analytics.funnel.map((f) => (
                                    <tr key={f.step} className="border-t border-line">
                                      <td className="px-4 py-2">
                                        <span className="text-ink">{f.label}</span>
                                        <span className="ml-1.5 font-mono text-[10.5px] text-faint">{f.step}</span>
                                      </td>
                                      <td className="tnum px-4 py-2 text-right font-mono text-ink">{fmtInt(f.sessions)}</td>
                                      <td className="tnum px-4 py-2 text-right font-mono text-muted">
                                        {f.share_of_sessions === null || f.share_of_sessions === undefined ? "—" : `${Math.round(f.share_of_sessions * 100)}%`}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <p className="border-t border-line px-4 py-2.5 text-[11px] leading-relaxed text-muted">
                              A session can reach a later stage without an earlier one (for example a visitor who starts with a lesson). Automated tests and opted-out browsers are never counted. No IP addresses or personal data are stored.
                            </p>
                          </Panel>
                          <Panel className="xl:col-span-5" title="Feature activity" subtitle="Accepted event counts in this range. Events, not unique people.">
                            {analytics.activity ? (
                              <dl className="divide-y divide-line text-[12.5px]">
                                {ACTIVITY_LABELS.map(([key, label]) => (
                                  <div key={key} className="flex items-center justify-between gap-3 py-1.5 first:pt-0 last:pb-0">
                                    <dt className="text-muted">{label}</dt>
                                    <dd className="tnum font-mono font-semibold text-ink">{fmtInt(analytics.activity?.[key] ?? 0)}</dd>
                                  </div>
                                ))}
                              </dl>
                            ) : (
                              <p className="text-[12.5px] text-muted">This server does not report feature activity counts yet.</p>
                            )}
                          </Panel>
                        </div>
                      )}

                      {analytics.definitions && Object.keys(analytics.definitions).length > 0 && (
                        <details className="rounded-md border border-line bg-surface px-4 py-3 sm:px-5">
                          <summary className="cursor-pointer text-[13px] font-semibold text-ink">How these numbers are defined</summary>
                          <dl className="mt-3 grid gap-x-6 gap-y-2.5 text-[12px] sm:grid-cols-2">
                            {Object.entries(analytics.definitions).map(([key, value]) => (
                              <div key={key}>
                                <dt className="font-mono text-[10.5px] uppercase tracking-wide text-faint">{key}</dt>
                                <dd className="mt-0.5 leading-relaxed text-muted">{value}</dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      )}

                      <div className="grid gap-5 xl:grid-cols-12">
                        <Panel
                          className="xl:col-span-8"
                          title="Daily trend"
                          subtitle="Page views (bars) and anonymous sessions (line) per UTC day."
                          actions={
                            <div className="flex flex-wrap gap-1.5">
                              <Button size="sm" variant="secondary" disabled={exporting !== null} onClick={() => runExport("analytics_csv")}>
                                {exporting === "analytics_csv" ? "Exporting…" : "Summary CSV"}
                              </Button>
                              <Button size="sm" variant="secondary" disabled={exporting !== null} onClick={() => runExport("analytics_json")}>
                                {exporting === "analytics_json" ? "Exporting…" : "Summary JSON"}
                              </Button>
                              <Button size="sm" variant="secondary" disabled={exporting !== null} onClick={() => runExport("events_csv")}>
                                {exporting === "events_csv" ? "Exporting…" : "Events CSV"}
                              </Button>
                            </div>
                          }
                        >
                          {dailyData.length === 0 ? (
                            <EmptyState title="No events in this range" description="Page views and sessions appear here after the first recorded events. Try widening the date range." />
                          ) : (
                            <>
                              <ChartBox height={260} label="Daily page views and anonymous sessions">
                                <ResponsiveContainer width="100%" height="100%">
                                  <ComposedChart data={dailyData} margin={{ top: 6, right: 8, left: -14, bottom: 0 }}>
                                    <CartesianGrid {...GRID_PROPS} />
                                    <XAxis dataKey="date" tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                                    <YAxis allowDecimals={false} tick={AXIS_TICK} stroke={AXIS_LINE.stroke} tickLine={false} />
                                    <Tooltip content={<ChartTooltip digits={0} />} cursor={{ fill: "var(--surface-3)", opacity: 0.5 }} />
                                    <Bar dataKey="page_views" name="Page views" fill={CHART_COLORS[0]} maxBarSize={22} />
                                    <Line type="monotone" dataKey="sessions" name="Anonymous sessions" stroke={CHART_COLORS[1]} strokeWidth={2} dot={{ r: 2 }} activeDot={{ r: 4 }} />
                                  </ComposedChart>
                                </ResponsiveContainer>
                              </ChartBox>
                              <p className="mt-2 text-[11px] text-muted">
                                A page view counts every load, including refreshes and your own visits. A session is one browser tab; it is not a verified unique person.
                              </p>
                            </>
                          )}
                        </Panel>

                        <Panel className="xl:col-span-4" title="Top pages" subtitle="Recorded from page_view events (path only, no query strings).">
                          <HBarList rows={(analytics.top_pages ?? []).map((p) => ({ label: p.path, value: p.views }))} empty="No page views in this range." />
                        </Panel>
                      </div>

                      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
                        <Panel title="Explored anatomical regions" subtitle="anatomy_view events by region.">
                          <HBarList rows={(analytics.top_regions ?? []).map((r) => ({ label: r.region, value: r.events }))} empty="No anatomy views in this range." />
                        </Panel>
                        <Panel title="Viewed datasets" subtitle="dataset_view events by dataset id.">
                          <HBarList rows={(analytics.top_datasets ?? []).map((d) => ({ label: d.dataset_id, value: d.events }))} empty="No dataset views in this range." />
                        </Panel>
                        <Panel title="Events by type" subtitle="All recorded event names.">
                          <HBarList rows={eventRows} empty="No events in this range." />
                        </Panel>
                        <Panel title="Campaign referrals" subtitle="Only when a visitor arrives with ?ref= or ?utm_source=.">
                          <HBarList rows={(analytics.campaigns ?? []).map((c) => ({ label: c.campaign, value: c.events }))} empty="No campaign-tagged visits in this range." />
                        </Panel>
                      </div>

                      {analytics.weekly && analytics.weekly.length > 0 && (
                        <Panel title="Weekly and monthly totals" padded={false}>
                          <div className="grid gap-0 md:grid-cols-2 md:divide-x md:divide-line">
                            <div className="px-4 py-3">
                              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">By week (starting Monday)</div>
                              <table className="w-full text-left text-[13px]">
                                <thead className="text-[11px] uppercase tracking-wide text-faint">
                                  <tr>
                                    <th scope="col" className="py-1 font-semibold">Week start</th>
                                    <th scope="col" className="py-1 text-right font-semibold">Page views</th>
                                    <th scope="col" className="py-1 text-right font-semibold">Sessions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {analytics.weekly.map((w) => (
                                    <tr key={w.week_start} className="border-t border-line">
                                      <td className="py-1.5 font-mono text-xs text-ink">{w.week_start}</td>
                                      <td className="tnum py-1.5 text-right font-mono text-xs text-ink">{fmtInt(w.page_views)}</td>
                                      <td className="tnum py-1.5 text-right font-mono text-xs text-ink">{fmtInt(w.sessions)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <div className="px-4 py-3">
                              <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">By month</div>
                              <table className="w-full text-left text-[13px]">
                                <thead className="text-[11px] uppercase tracking-wide text-faint">
                                  <tr>
                                    <th scope="col" className="py-1 font-semibold">Month</th>
                                    <th scope="col" className="py-1 text-right font-semibold">Page views</th>
                                    <th scope="col" className="py-1 text-right font-semibold">Sessions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {analytics.monthly.map((m) => (
                                    <tr key={m.month} className="border-t border-line">
                                      <td className="py-1.5 font-mono text-xs text-ink">{m.month}</td>
                                      <td className="tnum py-1.5 text-right font-mono text-xs text-ink">{fmtInt(m.page_views)}</td>
                                      <td className="tnum py-1.5 text-right font-mono text-xs text-ink">{fmtInt(m.sessions)}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        </Panel>
                      )}
                    </>
                  )}
                </section>
              )}

              {tab === "feedback" && (
                <section aria-label="Feedback inbox" className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex flex-wrap items-end gap-3">
                      <Field label="Status" htmlFor="fb-status-filter">
                        <SelectInput id="fb-status-filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-[160px]">
                          <option value="all">All statuses</option>
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </SelectInput>
                      </Field>
                      <Field label="Category" htmlFor="fb-category-filter">
                        <SelectInput id="fb-category-filter" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-[200px]">
                          <option value="all">All categories</option>
                          {CATEGORY_OPTIONS.map((c) => (
                            <option key={c.value} value={c.value}>
                              {c.label}
                            </option>
                          ))}
                        </SelectInput>
                      </Field>
                      <Button size="sm" variant="secondary" onClick={() => setFeedbackNonce((n) => n + 1)}>
                        Refresh
                      </Button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="secondary" disabled={exporting !== null} onClick={() => runExport("feedback_csv")}>
                        {exporting === "feedback_csv" ? "Exporting…" : "Export CSV"}
                      </Button>
                      <Button size="sm" variant="secondary" disabled={exporting !== null} onClick={() => runExport("feedback_json")}>
                        {exporting === "feedback_json" ? "Exporting…" : "Export JSON"}
                      </Button>
                    </div>
                  </div>

                  {updateError && (
                    <div role="alert" className="rounded border border-danger/40 bg-danger-soft px-3.5 py-2.5 text-[13px]">
                      {updateError}
                    </div>
                  )}

                  {feedbackError && !authBlocked && (
                    <div role="alert" className="rounded border border-danger/40 bg-danger-soft px-3.5 py-3 text-[13px]">
                      <div className="font-semibold">Feedback could not be loaded</div>
                      <div className="mt-0.5">{feedbackError.message}</div>
                      {feedbackError.code && <div className="mt-1 font-mono text-[11px] text-muted">code: {feedbackError.code}</div>}
                    </div>
                  )}

                  <Panel
                    title="Individual responses"
                    subtitle="Private by default. Do not quote or name reviewers publicly without their permission. Informal feedback is not clinical validation or endorsement."
                    padded={false}
                  >
                    {feedbackLoading && !feedback ? (
                      <div className="px-4 py-4">
                        <LoadingBlock rows={4} />
                      </div>
                    ) : !feedback ? null : feedback.items.length === 0 ? (
                      <div className="px-4 py-4">
                        <EmptyState
                          title="No feedback in this view"
                          description={
                            statusFilter !== "all" || categoryFilter !== "all"
                              ? "No response matches these filters. Clear the filters to see all responses."
                              : "Responses sent through the feedback form appear here. They are stored in the server SQLite database."
                          }
                        />
                      </div>
                    ) : (
                      <>
                        <div className="border-b border-line px-4 py-2 text-[11px] text-muted">
                          {feedback.items.length} of {feedback.total} responses shown{feedbackLoading ? " · refreshing…" : ""}
                        </div>
                        <ul className="divide-y divide-line">
                          {feedback.items.map((item) => (
                            <li key={item.id} className="px-4 py-3.5">
                              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                                  <span className="font-mono font-semibold text-ink">#{item.id}</span>
                                  <span className="rounded border border-line px-1.5 py-0.5 text-[11px] text-ink">{(CATEGORY_OPTIONS.find((c) => c.value === item.category)?.label) ?? item.category}</span>
                                  {item.role && <span className="text-muted">role: {item.role.replace(/_/g, " ")}</span>}
                                  {item.background && <span className="text-muted">· {item.background}</span>}
                                  <span className="font-mono text-[11px] text-faint">{fmtDateTime(item.created_at)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <label htmlFor={`status-${item.id}`} className="text-[11px] text-muted">
                                    Status
                                  </label>
                                  <SelectInput
                                    id={`status-${item.id}`}
                                    value={item.status}
                                    disabled={updatingId === item.id}
                                    onChange={(e) => void patchStatus(item, e.target.value)}
                                    className="h-8 w-[150px] text-xs"
                                  >
                                    {STATUS_OPTIONS.map((s) => (
                                      <option key={s.value} value={s.value}>
                                        {s.label}
                                      </option>
                                    ))}
                                  </SelectInput>
                                </div>
                              </div>
                              <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-ink">{item.message}</p>
                              {item.contact && <p className="mt-1.5 text-xs text-muted">Contact (private): {item.contact}</p>}
                              {item.updated_at && item.updated_at !== item.created_at && (
                                <p className="mt-1 font-mono text-[11px] text-faint">updated {fmtDateTime(item.updated_at)}</p>
                              )}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </Panel>
                </section>
              )}
            </>
          )}

          {authed && (
            <p className="text-[11px] leading-relaxed text-muted">
              Privacy: usage events store an anonymous per-tab session id, a random event id, page path, event name and small context fields (region, dataset id, campaign tag). No IP addresses, cookies, browser fingerprints, names or patient data are stored.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
