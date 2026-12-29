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
  ["lesson_viewed", "Lesson views"],
  ["lesson_bookmarked", "Lesson bookmarks"],
  ["practice_answered", "Practice answers"],
  ["worksheet_printed", "Worksheet prints"],
  ["feedback_view", "Feedback page views"],
  ["mode_changed", "Mode switches"],
  ["app_error", "Application errors"],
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
  ["usefulness_answered", "Usefulness answers"],
];

const STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "received", label: "Received" },
  { value: "under_review", label: "Under review" },
  { value: "resolved", label: "Resolved" },
  { value: "implemented", label: "Implemented" },
  { value: "declined", label: "Declined" },
  { value: "duplicate", label: "Duplicate" },
];

const PRIORITY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

const CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "incorrect_label", label: "Incorrect anatomical label" },
  { value: "confusing_explanation", label: "Confusing explanation" },
  { value: "missing_region", label: "Missing anatomical region" },
  { value: "incorrect_imaging", label: "Incorrect imaging information" },
  { value: "technical", label: "Technical malfunction" },
  { value: "educational_suggestion", label: "Educational suggestion" },
  { value: "general", label: "General feedback" },
  { value: "usability", label: "Usability (legacy)" },
  { value: "scientific", label: "Scientific / technical (legacy)" },
  { value: "evaluation", label: "Research or educational use (legacy)" },
  { value: "feature", label: "Feature request (legacy)" },
  { value: "application", label: "Application / collaboration (legacy)" },
  { value: "other", label: "Other (legacy)" },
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
    // Owner visits are excluded from analytics by default in this browser.
    setAnalyticsOptOut(true);
    setExcludeOwnVisits(true);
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
  const [rangePreset, setRangePreset] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const rangeQuery = useMemo(() => {
    const p = new URLSearchParams();
    if (rangePreset === "custom") {
      if (fromDate) p.set("from", fromDate);
      if (toDate) p.set("to", toDate);
    } else {
      p.set("preset", rangePreset);
    }
    return p.toString();
  }, [rangePreset, fromDate, toDate]);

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
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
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
      if (priorityFilter !== "all") p.set("priority", priorityFilter);
      if (appliedSearch.trim()) p.set("q", appliedSearch.trim());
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
  }, [token, statusFilter, categoryFilter, priorityFilter, appliedSearch]);

  useEffect(() => {
    void loadFeedback();
  }, [loadFeedback, feedbackNonce]);

  const patchFeedback = async (item: OwnerFeedbackItem, change: { status?: string; priority?: string }) => {
    if (!token) return;
    setUpdatingId(item.id);
    setUpdateError(null);
    try {
      const updated = await ownerFetch<{ ok: boolean; item?: OwnerFeedbackItem }>(`/api/owner/feedback/${item.id}`, token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change),
      });
      const merged = { ...item, ...(updated?.item ?? {}), ...change };
      setFeedback((prev) => {
        if (!prev) return prev;
        if (
          (statusFilter !== "all" && merged.status !== statusFilter) ||
          (priorityFilter !== "all" && merged.priority !== priorityFilter)
        ) {
          return { items: prev.items.filter((x) => x.id !== item.id), total: Math.max(0, prev.total - 1) };
        }
        return { ...prev, items: prev.items.map((x) => (x.id === item.id ? { ...x, ...merged } : x)) };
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
        if (categoryFilter !== "all") p.set("category", categoryFilter);
        if (priorityFilter !== "all") p.set("priority", priorityFilter);
        if (appliedSearch.trim()) p.set("q", appliedSearch.trim());
        path = `/api/owner/feedback/export?${p.toString()}`;
        fallback = "orthoscope_feedback.csv";
      } else {
        const p = new URLSearchParams({ format: "json" });
        if (statusFilter !== "all") p.set("status", statusFilter);
        if (categoryFilter !== "all") p.set("category", categoryFilter);
        if (priorityFilter !== "all") p.set("priority", priorityFilter);
        if (appliedSearch.trim()) p.set("q", appliedSearch.trim());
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

  /* ----------------------------- range helpers ----------------------------- */
  const fmtRate = (v: number | null | undefined): string => (v === null || v === undefined ? "—" : `${Math.round(v * 1000) / 10}%`);
  const fmtSeconds = (v: number | null | undefined): string => (v === null || v === undefined ? "—" : `${v.toFixed(1)} s`);
  const latestWeekly = analytics?.weekly?.length ? analytics.weekly[analytics.weekly.length - 1] : null;
  const latestMonthly = analytics?.monthly?.length ? analytics.monthly[analytics.monthly.length - 1] : null;
  const PRESETS: Array<{ id: string; label: string }> = [
    { id: "today", label: "Today" },
    { id: "7d", label: "Last 7 days" },
    { id: "30d", label: "Last 30 days" },
    { id: "90d", label: "Last 90 days" },
    { id: "all", label: "All time" },
    { id: "custom", label: "Custom" },
  ];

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
                      {rangePreset === "custom" && (
                        <>
                          <div>
                            <label htmlFor="range-from" className="block text-[11px] font-semibold text-muted">From</label>
                            <TextInput id="range-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-[150px]" />
                          </div>
                          <div>
                            <label htmlFor="range-to" className="block text-[11px] font-semibold text-muted">To</label>
                            <TextInput id="range-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-[150px]" />
                          </div>
                        </>
                      )}
                      <div className="flex flex-wrap gap-1 pb-0.5" role="group" aria-label="Date range">
                        {PRESETS.map((pr) => (
                          <button
                            key={pr.id}
                            type="button"
                            data-range-preset={pr.id}
                            aria-pressed={rangePreset === pr.id}
                            onClick={() => {
                              setRangePreset(pr.id);
                              if (pr.id === "custom") {
                                const now = new Date();
                                if (!toDate) setToDate(isoDate(now));
                                if (!fromDate) setFromDate(isoDate(new Date(now.getTime() - 29 * 86400000)));
                              }
                            }}
                            className={`rounded border px-2 py-1 text-xs ${rangePreset === pr.id ? "border-ink bg-ink text-bg" : "border-line text-muted hover:text-ink"}`}
                          >
                            {pr.label}
                          </button>
                        ))}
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
                        <Stat label="Page views" value={analytics.totals.page_views} hint="One page load = one view. Reloads count again." />
                        <Stat label="Estimated unique visitors" value={analytics.totals.unique_visitors_estimate ?? analytics.totals.distinct_sessions} hint="Distinct anonymous browser-tab sessions. An estimate, not verified people." />
                        <Stat label="Returning visitors" value="Not measured" hint="Cannot be estimated responsibly without a persistent identifier. None is used." />
                        <Stat label="Anonymous sessions" value={analytics.totals.distinct_sessions} hint="One browser tab with activity. Not verified people." />
                        <Stat label="Active sessions (5 min)" value={analytics.totals.active_sessions_5m} hint="Sessions with an event in the last five minutes." />
                        <Stat label="Daily active sessions" value={analytics.totals.active_sessions_today ?? 0} hint="Distinct sessions today (UTC)." />
                        <Stat label="Weekly active sessions" value={latestWeekly ? (latestWeekly.active_sessions ?? latestWeekly.sessions) : 0} hint={latestWeekly ? `Week starting ${latestWeekly.week_start}.` : "No sessions in range."} />
                        <Stat label="Monthly active sessions" value={latestMonthly ? (latestMonthly.active_sessions ?? latestMonthly.sessions) : 0} hint={latestMonthly ? `Month ${latestMonthly.month}.` : "No sessions in range."} />
                        <Stat label="Engaged sessions" value={analytics.totals.engaged_sessions} hint="4+ events, 30 s+ activity, or a marked engagement event." />
                        <Stat label="Engagement rate" value={fmtRate(analytics.totals.engagement_rate)} hint="Engaged sessions divided by all sessions." />
                        <Stat label="Avg engaged session" value={fmtSeconds(analytics.totals.avg_engaged_session_seconds)} hint="Mean visible time from session_end reports." />
                        <Stat label="Median active time" value={fmtSeconds(analytics.totals.median_engaged_session_seconds)} hint="Median visible time for the same sessions that sent a session_end duration." />
                        <Stat label="Time to first interaction" value={fmtSeconds(analytics.totals.time_to_first_interaction_seconds)} hint="Median seconds from the first recorded event to the first non-page-view action." />
                        <Stat label="Quiz accuracy" value={fmtRate(analytics.totals.quiz_accuracy)} hint={`${fmtInt(analytics.totals.quiz_correct_answers ?? 0)} correct, ${fmtInt(analytics.totals.quiz_incorrect_answers ?? 0)} incorrect answers with a recorded outcome.`} />
                        <Stat label="Imaging interactions" value={analytics.totals.imaging_interactions ?? 0} hint="Slice/plane/view changes, rendered images, overlays and workspace actions." />
                        <Stat label="Lessons started" value={analytics.totals.lessons_started_sessions ?? 0} hint="Sessions that opened or answered a lesson." />
                        <Stat label="Lessons completed" value={analytics.totals.lessons_completed_sessions ?? 0} hint="Sessions with a completed knowledge check." />
                        <Stat label="Quiz participation" value={analytics.totals.quiz_participation_sessions ?? 0} hint="Sessions with a knowledge-check or practice answer." />
                        <Stat label="Structures identified (2.0)" value={analytics.totals.structures_selected ?? 0} hint="Times a visitor locked a structure on an annotated image. Hover alone is not counted." />
                        <Stat label="Visitors who identified a structure" value={analytics.totals.first_structure_identified ?? 0} hint="Sessions that locked their first structure (once per tab)." />
                        <Stat label="Daily challenge completions" value={analytics.totals.daily_challenges_completed ?? 0} hint={`Started: ${fmtInt(analytics.totals.daily_challenges_started ?? 0)} rounds. Answers are not stored.`} />
                        <Stat label="Tutorial completion rate" value={fmtRate(analytics.totals.tutorial_completion_rate)} hint={`${analytics.totals.tour_sessions_completed} completed of ${analytics.totals.tour_sessions_started} started sessions.`} />
                        <Stat label="Feedback received" value={analytics.totals.feedback_count} hint={`Technical issue reports: ${fmtInt(analytics.totals.feedback_technical_reports ?? 0)}.`} />
                        <Stat label="Application errors" value={analytics.totals.application_errors ?? 0} hint="Privacy-safe error-family events (no messages or stacks)." />
                        <Stat label="Downloads" value={analytics.totals.downloads} hint="Successful research export downloads." />
                        <Stat label="Events recorded" value={analytics.totals.events_total} hint="All accepted, de-duplicated events." />
                      </dl>

                      {analytics.funnel && analytics.funnel.length > 0 && (
                        <div className="grid gap-5 xl:grid-cols-12">
                          <Panel
                            className="xl:col-span-7"
                            title="Visitor funnel"
                            subtitle="Eight stages: website opened → exploration started → medical image intentionally opened → structure identified → comparison or lesson started → quiz attempted → lesson completed → feedback submitted. Each stage counts anonymous browser-tab sessions with at least one qualifying event in this range. Stages need not happen in order, and later stages can exceed earlier ones when visitors take another route. These are sessions, not verified people."
                            padded={false}
                          >
                            <div className="scroll-thin overflow-x-auto">
                              <table className="w-full min-w-[420px] border-collapse text-left text-[12.5px]">
                                <thead className="bg-surface2 font-mono text-[10px] uppercase tracking-wide text-faint">
                                  <tr>
                                    <th scope="col" className="px-4 py-2 font-semibold">Stage</th>
                                    <th scope="col" className="px-4 py-2 text-right font-semibold">Sessions</th>
                                    <th scope="col" className="px-4 py-2 text-right font-semibold">Share of sessions</th>
                                    <th scope="col" className="px-4 py-2 text-right font-semibold">Share of stage 1</th>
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
                                      <td className="tnum px-4 py-2 text-right font-mono text-muted">
                                        {f.share_of_first_stage === null || f.share_of_first_stage === undefined
                                          ? "—"
                                          : `${Math.round(f.share_of_first_stage * 100)}%`}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <p className="border-t border-line px-4 py-2.5 text-[11px] leading-relaxed text-muted">
                              A session can reach a later stage without an earlier one (for example a visitor who starts with a lesson). Automated page renders and hover alone never count as structure identification, and only a boolean correctness flag is stored for quiz accuracy. Automated tests and opted-out browsers are never counted. No IP addresses or personal data are stored.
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

                      {(analytics.top_structures?.length || analytics.top_lessons?.length || analytics.versions?.length) ? (
                        <div className="grid gap-5 xl:grid-cols-3">
                          <Panel title="Most selected structures" subtitle="Structure selections on annotated images, volumes and anatomy pages. Events, not people." padded={false}>
                            {analytics.top_structures?.length ? (
                              <ul className="divide-y divide-line text-[12.5px]">
                                {analytics.top_structures.slice(0, 10).map((row) => (
                                  <li key={row.structure} className="flex items-center justify-between gap-3 px-4 py-2">
                                    <span className="truncate font-mono text-[11.5px] text-ink">{row.structure}</span>
                                    <span className="tnum font-mono text-muted">{fmtInt(row.events)}</span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="px-4 py-3 text-[12.5px] text-muted">No structure selections recorded in this range.</p>
                            )}
                          </Panel>
                          <Panel title="Most popular lessons" subtitle="Lesson views and completions from lesson events." padded={false}>
                            {analytics.top_lessons?.length ? (
                              <ul className="divide-y divide-line text-[12.5px]">
                                {analytics.top_lessons.slice(0, 10).map((row) => (
                                  <li key={row.lesson} className="flex items-center justify-between gap-3 px-4 py-2">
                                    <span className="truncate font-mono text-[11.5px] text-ink">{row.lesson}</span>
                                    <span className="tnum font-mono text-muted">{fmtInt(row.viewed)} viewed · {fmtInt(row.completed)} completed</span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="px-4 py-3 text-[12.5px] text-muted">No lesson events recorded in this range.</p>
                            )}
                          </Panel>
                          <Panel title="Content versions" subtitle="Event metadata version (v) and feedback client version. Older events are unversioned." padded={false}>
                            {analytics.versions?.length ? (
                              <div className="scroll-thin overflow-x-auto">
                                <table className="w-full border-collapse text-left text-[12px]">
                                  <thead className="bg-surface2 font-mono text-[10px] uppercase tracking-wide text-faint">
                                    <tr>
                                      <th scope="col" className="px-4 py-2 font-semibold">Version</th>
                                      <th scope="col" className="px-4 py-2 text-right font-semibold">Events</th>
                                      <th scope="col" className="px-4 py-2 text-right font-semibold">Sessions</th>
                                      <th scope="col" className="px-4 py-2 text-right font-semibold">Feedback</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {analytics.versions.map((row) => (
                                      <tr key={row.version} className="border-t border-line">
                                        <td className="px-4 py-2 font-mono text-[11.5px] text-ink">{row.version}</td>
                                        <td className="tnum px-4 py-2 text-right font-mono text-muted">{fmtInt(row.events)}</td>
                                        <td className="tnum px-4 py-2 text-right font-mono text-muted">{fmtInt(row.sessions)}</td>
                                        <td className="tnum px-4 py-2 text-right font-mono text-muted">{fmtInt(row.feedback)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <p className="px-4 py-3 text-[12.5px] text-muted">No versioned events recorded in this range.</p>
                            )}
                          </Panel>
                        </div>
                      ) : null}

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
                        <Panel title="Referral sources" subtitle="Campaign tag (?ref= or ?utm_source=) or coarse category: direct, internal, search, social, external.">
                          <HBarList rows={(analytics.referral_sources ?? analytics.campaigns ?? []).map((c) => ({ label: c.campaign, value: c.events }))} empty="No referral data in this range." />
                        </Panel>
                      </div>

                      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
                        <Panel title="Most viewed imaging cases" subtitle="Synthetic exam ids only; fixture data, never patients.">
                          <HBarList rows={(analytics.top_cases ?? []).map((c) => ({ label: c.case_key, value: c.events }))} empty="No case-linked imaging events in this range." />
                        </Panel>
                        <Panel title="Device categories" subtitle="Coarse category from viewport width only.">
                          <HBarList rows={(analytics.top_devices ?? []).map((d) => ({ label: d.device, value: d.events }))} empty="No device data in this range." />
                        </Panel>
                        <Panel title="Lessons and quizzes" subtitle="Session counts and answer events.">
                          <HBarList
                            rows={
                              analytics.lessons
                                ? [
                                    { label: "Lesson views (events)", value: analytics.lessons.started_events ?? 0 },
                                    { label: "Lessons completed (events)", value: analytics.lessons.completed_events ?? 0 },
                                    { label: "Lesson sessions started", value: analytics.lessons.started_sessions ?? 0 },
                                    { label: "Lesson sessions completed", value: analytics.lessons.completed_sessions ?? 0 },
                                    { label: "Quiz answers (events)", value: analytics.lessons.quiz_answer_events ?? 0 },
                                    { label: "Bookmarks (events)", value: analytics.lessons.bookmark_events ?? 0 },
                                    { label: "Worksheet prints", value: analytics.lessons.worksheet_prints ?? 0 },
                                  ]
                                : []
                            }
                            empty="No lesson events in this range."
                          />
                        </Panel>
                        <Panel title="Reliability and feedback" subtitle="Error events and structured feedback answers.">
                          <ul className="space-y-1.5 text-[13px]">
                            <li className="flex justify-between gap-3"><span className="text-muted">Application errors (events)</span><span className="font-mono font-semibold text-ink">{fmtInt(analytics.errors?.events ?? 0)}</span></li>
                            <li className="flex justify-between gap-3"><span className="text-muted">Sessions with an error</span><span className="font-mono font-semibold text-ink">{fmtInt(analytics.errors?.sessions ?? 0)}</span></li>
                            <li className="flex justify-between gap-3"><span className="text-muted">Technical issue reports</span><span className="font-mono font-semibold text-ink">{fmtInt(analytics.feedback_summary?.technical_issue_reports ?? 0)}</span></li>
                            {Object.entries(analytics.feedback_summary?.again ?? {}).map(([k, v]) => (
                              <li key={`again-${k}`} className="flex justify-between gap-3"><span className="text-muted">Would use again: {k}</span><span className="font-mono font-semibold text-ink">{fmtInt(v)}</span></li>
                            ))}
                            {Object.entries(analytics.feedback_summary?.ease ?? {}).sort().map(([k, v]) => (
                              <li key={`ease-${k}`} className="flex justify-between gap-3"><span className="text-muted">Ease rating {k} / 5</span><span className="font-mono font-semibold text-ink">{fmtInt(v)}</span></li>
                            ))}
                          </ul>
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
                                    <th scope="col" className="py-1 text-right font-semibold">Active sessions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {analytics.weekly.map((w) => (
                                    <tr key={w.week_start} className="border-t border-line">
                                      <td className="py-1.5 font-mono text-xs text-ink">{w.week_start}</td>
                                      <td className="tnum py-1.5 text-right font-mono text-xs text-ink">{fmtInt(w.page_views)}</td>
                                      <td className="tnum py-1.5 text-right font-mono text-xs text-ink">{fmtInt(w.active_sessions ?? w.sessions)}</td>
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
                                    <th scope="col" className="py-1 text-right font-semibold">Active sessions</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {analytics.monthly.map((m) => (
                                    <tr key={m.month} className="border-t border-line">
                                      <td className="py-1.5 font-mono text-xs text-ink">{m.month}</td>
                                      <td className="tnum py-1.5 text-right font-mono text-xs text-ink">{fmtInt(m.page_views)}</td>
                                      <td className="tnum py-1.5 text-right font-mono text-xs text-ink">{fmtInt(m.active_sessions ?? m.sessions)}</td>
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
                      <Field label="Priority" htmlFor="fb-priority-filter">
                        <SelectInput id="fb-priority-filter" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="w-[130px]">
                          <option value="all">All priorities</option>
                          {PRIORITY_OPTIONS.map((x) => (
                            <option key={x.value} value={x.value}>
                              {x.label}
                            </option>
                          ))}
                        </SelectInput>
                      </Field>
                      <Field label="Search" htmlFor="fb-search">
                        <form
                          className="flex items-center gap-1.5"
                          onSubmit={(e) => {
                            e.preventDefault();
                            setAppliedSearch(searchQuery);
                            setFeedbackNonce((n) => n + 1);
                          }}
                        >
                          <TextInput
                            id="fb-search"
                            type="search"
                            value={searchQuery}
                            maxLength={120}
                            placeholder="message, page, version"
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-8 w-[190px] text-xs"
                          />
                          <Button type="submit" size="sm" variant="secondary">
                            Search
                          </Button>
                        </form>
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
                                  <span
                                    className={
                                      item.priority === "urgent" || item.priority === "high"
                                        ? "rounded border border-warn/60 bg-warn-soft px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-ink"
                                        : "rounded border border-line px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-muted"
                                    }
                                  >
                                    {item.priority || "normal"}
                                  </span>
                                  {item.client_version && <span className="font-mono text-[10.5px] text-faint">v{item.client_version}</span>}
                                  {item.role && <span className="text-muted">role: {item.role.replace(/_/g, " ")}</span>}
                                  {item.background && <span className="text-muted">· {item.background}</span>}
                                  <span className="font-mono text-[11px] text-faint">{fmtDateTime(item.created_at)}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <label htmlFor={`status-${item.id}`} className="text-[11px] text-muted">
                                    Status
                                  </label>
                                  <SelectInput
                                    id={`status-${item.id}`}
                                    value={item.status}
                                    disabled={updatingId === item.id}
                                    onChange={(e) => void patchFeedback(item, { status: e.target.value })}
                                    className="h-8 w-[140px] text-xs"
                                  >
                                    {STATUS_OPTIONS.map((s) => (
                                      <option key={s.value} value={s.value}>
                                        {s.label}
                                      </option>
                                    ))}
                                  </SelectInput>
                                  <label htmlFor={`priority-${item.id}`} className="text-[11px] text-muted">
                                    Priority
                                  </label>
                                  <SelectInput
                                    id={`priority-${item.id}`}
                                    value={item.priority || "normal"}
                                    disabled={updatingId === item.id}
                                    onChange={(e) => void patchFeedback(item, { priority: e.target.value })}
                                    className="h-8 w-[105px] text-xs"
                                  >
                                    {PRIORITY_OPTIONS.map((x) => (
                                      <option key={x.value} value={x.value}>
                                        {x.label}
                                      </option>
                                    ))}
                                  </SelectInput>
                                </div>
                              </div>
                              <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-ink">{item.message}</p>
                              {(item.goal || item.ease || item.helpful || item.confusing || item.want_added || item.again || item.technical_issue) && (
                                <dl className="mt-2 grid gap-x-5 gap-y-1.5 border-l-2 border-line pl-3 text-[12px] leading-relaxed sm:grid-cols-2">
                                  {item.goal && <div><dt className="font-semibold text-muted">Trying to accomplish</dt><dd className="text-ink">{item.goal}</dd></div>}
                                  {typeof item.ease === "number" && <div><dt className="font-semibold text-muted">Ease of navigation</dt><dd className="text-ink">{item.ease} / 5</dd></div>}
                                  {item.helpful && <div><dt className="font-semibold text-muted">Most helpful</dt><dd className="text-ink">{item.helpful}</dd></div>}
                                  {item.again && <div><dt className="font-semibold text-muted">Would use again</dt><dd className="text-ink">{item.again}</dd></div>}
                                  {item.technical_issue && <div><dt className="font-semibold text-muted">Technical problem</dt><dd className="text-ink">{item.page_path || "page not given"}</dd></div>}
                                  {item.confusing && <div className="sm:col-span-2"><dt className="font-semibold text-muted">Confusing</dt><dd className="text-ink">{item.confusing}</dd></div>}
                                  {item.want_added && <div className="sm:col-span-2"><dt className="font-semibold text-muted">Wanted added</dt><dd className="text-ink">{item.want_added}</dd></div>}
                                </dl>
                              )}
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
              Privacy: usage events store an anonymous per-tab session id, a random event id, page path, event name and small context fields (region, synthetic case key, referral category, coarse device type). No IP addresses, cookies, browser fingerprints, names or patient data are stored. Usage events are deleted after 180 days. Unlocking this console turns on “Exclude my visits” in this browser, and automated browsers never send events.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
