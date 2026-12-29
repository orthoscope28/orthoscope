"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronLeft, ChevronRight, Copy, Send } from "lucide-react";
import { clsx } from "clsx";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { Callout } from "@/components/ui/Callout";
import { Field, SelectInput, TextArea, TextInput } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { usePageView } from "@/lib/hooks";
import { ApiError, apiFetch } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { CONTACT_EMAIL, feedbackCollectorUrl, feedbackEmailConfigured } from "@/lib/contact";
import { track } from "@/lib/analytics";
import { SITE_VERSION } from "@/lib/site";

const ROLES = [
  { value: "", label: "Prefer not to say" },
  { value: "student", label: "Student" },
  { value: "educator", label: "Educator or teacher" },
  { value: "researcher", label: "Researcher" },
  { value: "healthcare_professional", label: "Healthcare professional" },
  { value: "general_visitor", label: "General visitor" },
];

const CATEGORIES = [
  { value: "incorrect_label", label: "Incorrect anatomical label", hint: "A structure name, outline, landmark point or side looks wrong." },
  { value: "confusing_explanation", label: "Confusing explanation", hint: "A lesson, caption, quiz answer or definition is unclear." },
  { value: "missing_region", label: "Missing anatomical region", hint: "A body region, view, image or structure is missing." },
  { value: "incorrect_imaging", label: "Incorrect imaging information", hint: "A modality, orientation, sequence label or radiologic statement is wrong." },
  { value: "technical", label: "Technical malfunction", hint: "A page, image, viewer control or download does not work." },
  { value: "educational_suggestion", label: "Educational suggestion", hint: "An idea for lessons, pathways, quizzes or classroom use." },
  { value: "general", label: "General feedback", hint: "Anything else about the platform." },
];

const HELPFUL = [
  { value: "", label: "Choose one (optional)" },
  { value: "explore", label: "Explore annotated images" },
  { value: "learn", label: "Lessons and pathways" },
  { value: "compare", label: "Compare views and modalities" },
  { value: "cases", label: "Documented cases" },
  { value: "volumes", label: "Volume and 3D viewer" },
  { value: "anatomy", label: "Anatomy Explorer" },
  { value: "workspace", label: "Imaging Workspace" },
  { value: "about", label: "About page" },
  { value: "not_sure", label: "Not sure yet" },
];

const AGAIN = [
  { value: "", label: "Choose one (optional)" },
  { value: "yes", label: "Yes" },
  { value: "maybe", label: "Maybe" },
  { value: "no", label: "No" },
];

const EASE_LABELS: Record<number, string> = {
  1: "Very hard",
  2: "Hard",
  3: "Okay",
  4: "Easy",
  5: "Very easy",
};

interface FeedbackPayload {
  category: string;
  message: string;
  role?: string | null;
  background?: string | null;
  contact?: string | null;
  goal?: string | null;
  ease?: number | null;
  helpful?: string | null;
  confusing?: string | null;
  want_added?: string | null;
  again?: string | null;
  technical_issue?: boolean;
  page_path?: string | null;
  client_version?: string | null;
  website?: string;
  elapsed_ms?: number;
}

function composeSummary(payload: FeedbackPayload): string {
  const lines: string[] = [];
  lines.push(`Category: ${CATEGORIES.find((c) => c.value === payload.category)?.label ?? payload.category}`);
  if (payload.role) lines.push(`Background: ${ROLES.find((r) => r.value === payload.role)?.label ?? payload.role}`);
  if (payload.goal) lines.push(`Trying to accomplish: ${payload.goal}`);
  if (typeof payload.ease === "number") lines.push(`Ease of navigation (1-5): ${payload.ease} (${EASE_LABELS[payload.ease]})`);
  if (payload.helpful) lines.push(`Most helpful: ${HELPFUL.find((h) => h.value === payload.helpful)?.label ?? payload.helpful}`);
  if (payload.confusing) lines.push(`Confusing: ${payload.confusing}`);
  if (payload.want_added) lines.push(`Would like added: ${payload.want_added}`);
  if (payload.again) lines.push(`Would use again: ${AGAIN.find((a) => a.value === payload.again)?.label ?? payload.again}`);
  if (payload.technical_issue) lines.push(`Technical problem reported on page: ${payload.page_path || "not given"}`);
  else if (payload.page_path) lines.push(`Page context: ${payload.page_path}`);
  if (payload.client_version) lines.push(`Content version: ${payload.client_version}`);
  lines.push("", "Comments:", payload.message);
  if (payload.contact) lines.push("", `Contact (optional, private): ${payload.contact}`);
  lines.push("", "Sent from the OrthoScope feedback page. No patient information is included.");
  return lines.join("\n");
}

export default function FeedbackPage() {
  usePageView("feedback");
  const startedAt = useRef<number>(typeof Date.now === "function" ? Date.now() : 0);
  const [role, setRole] = useState("");
  const [category, setCategory] = useState("general");
  const [goal, setGoal] = useState("");
  const [ease, setEase] = useState<number | null>(null);
  const [helpful, setHelpful] = useState("");
  const [confusing, setConfusing] = useState("");
  const [wantAdded, setWantAdded] = useState("");
  const [again, setAgain] = useState("");
  const [technical, setTechnical] = useState(false);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [website, setWebsite] = useState(""); // honeypot: real visitors never fill this
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stored, setStored] = useState<{ id?: number | null; message: string; at: string } | null>(null);
  const [emailFallback, setEmailFallback] = useState<{ summary: string; mailto: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [context, setContext] = useState<{ from: string; image: string; structure: string; lesson: string } | null>(null);

  // Non-sensitive context from links such as "Report this annotation" in Explore or "Lesson feedback" on Learn.
  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const clean = (v: string | null) => (v ?? "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 60);
      const next = { from: clean(p.get("from")), image: clean(p.get("image")), structure: clean(p.get("structure")), lesson: clean(p.get("lesson")) };
      if (next.from || next.image || next.structure || next.lesson) setContext(next);
      const wanted = p.get("category") ?? "";
      const allowed = new Set(CATEGORIES.map((c) => c.value));
      if (allowed.has(wanted)) setCategory(wanted);
      else if (next.image || next.structure) setCategory("incorrect_label");
      else if (next.lesson) setCategory("confusing_explanation");
      else if (next.from === "explore" || next.from === "compare" || next.from === "cases" || next.from === "volumes") setCategory("technical");
    } catch {
      /* ignore */
    }
  }, []);

  const collector = useMemo(() => feedbackCollectorUrl(), []);
  const emailReady = useMemo(() => feedbackEmailConfigured(), []);

  const selectedCategory = CATEGORIES.find((c) => c.value === category);

  const buildPayload = (): FeedbackPayload => ({
    category,
    message: message.trim(),
    role: role || null,
    contact: contact.trim() || null,
    goal: goal.trim() || null,
    ease,
    helpful: helpful || null,
    confusing: confusing.trim() || null,
    want_added: wantAdded.trim() || null,
    again: again || null,
    technical_issue: technical,
    page_path: (() => {
      const path = typeof window !== "undefined" ? window.location.pathname : "";
      const parts = [
        context?.from ? `from=${context.from}` : "",
        context?.image ? `image=${context.image}` : "",
        context?.structure ? `structure=${context.structure}` : "",
        context?.lesson ? `lesson=${context.lesson}` : "",
      ].filter(Boolean);
      if (parts.length) return `${path}?${parts.join("&")}`;
      return technical && path ? path : null;
    })(),
    client_version: SITE_VERSION,
    website,
    elapsed_ms: Math.max(0, Date.now() - startedAt.current),
  });

  const resetForm = () => {
    setGoal("");
    setEase(null);
    setHelpful("");
    setConfusing("");
    setWantAdded("");
    setAgain("");
    setTechnical(false);
    setMessage("");
    setContact("");
    setWebsite("");
    startedAt.current = Date.now();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStored(null);
    setEmailFallback(null);
    setCopied(false);
    if (website.trim()) {
      // Honeypot filled: quietly show a neutral confirmation without sending anything.
      setStored({ id: null, message: "Thank you. Your feedback was received.", at: new Date().toISOString() });
      return;
    }
    if (message.trim().length < 10) {
      setError("Please write at least 10 characters in the comments field.");
      return;
    }
    if (goal.length > 300 || confusing.length > 500 || wantAdded.length > 500 || contact.length > 120) {
      setError("One of the answers is too long. Please shorten it.");
      return;
    }
    const payload = buildPayload();

    if (collector) {
      setSubmitting(true);
      try {
        const res = await fetch(collector, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          let detail = "The feedback could not be sent. Please try again.";
          try {
            const body = (await res.json()) as { detail?: unknown; error?: string };
            if (typeof body.error === "string") detail = body.error;
            else if (typeof body.detail === "string") detail = body.detail;
          } catch {
            /* keep generic message */
          }
          throw new Error(detail);
        }
        const data = (await res.json()) as { id?: number | null; message?: string };
        setStored({
          id: data.id ?? null,
          message: data.message || "Thank you. Your feedback was stored for owner review.",
          at: new Date().toISOString(),
        });
        track("feedback_submit", "feedback", { category, technical: technical || category === "technical" ? 1 : 0, channel: "collector" }, { engaged: true });
        resetForm();
      } catch (err: unknown) {
        setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "The feedback could not be sent.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // No collector on this static build: use the project contact email, or show a copyable summary.
    const summary = composeSummary(payload);
    const subject = encodeURIComponent("OrthoScope feedback");
    const mailto = emailReady ? `mailto:${CONTACT_EMAIL}?subject=${subject}&body=${encodeURIComponent(summary)}` : null;
    setEmailFallback({ summary, mailto });
    track("feedback_submit", "feedback", { category, technical: technical || category === "technical" ? 1 : 0, channel: "email_or_copy" }, { engaged: true });
  };

  const copySummary = async () => {
    if (!emailFallback) return;
    try {
      await navigator.clipboard.writeText(emailFallback.summary);
      setCopied(true);
    } catch {
      setError("Copy failed. Select the text and copy it manually.");
    }
  };

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader
        eyebrow="Feedback · students, educators, researchers, clinicians, visitors"
        title="Send feedback"
        subtitle="OrthoScope improves when people tell us what is unclear, wrong or missing. Every question is optional except the general comments box, and anonymous responses are welcome. Your answers stay private to the project owner."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Panel title="Feedback form" subtitle="This form is for comments about the platform only. It is not clinical validation or a medical endorsement.">
            {context ? (
              <p className="mb-4 rounded-md border border-line bg-surface2 px-3 py-2 text-[12px] leading-relaxed text-muted">
                Attached context: {context.from === "explore" ? "Explore" : context.from || "page"}
                {context.image ? ` · image ${context.image}` : ""}
                {context.structure ? ` · structure ${context.structure}` : ""}{context.lesson ? ` · lesson ${context.lesson}` : ""}. No personal data is attached.
              </p>
            ) : null}
            {stored && (
              <Callout tone="success" title="Feedback received">
                <p>{stored.message}</p>
                <p className="mt-1 font-mono text-[11px] text-muted">
                  {stored.id ? `Reference #${stored.id} · ` : ""}
                  {fmtDateTime(stored.at)}
                </p>
                <p className="mt-1.5 text-xs">
                  <button type="button" className="text-accent underline" onClick={() => setStored(null)}>
                    Send another response
                  </button>
                </p>
              </Callout>
            )}

            {!stored && !emailFallback && (
              <form onSubmit={submit} className="space-y-4" noValidate>
                <Callout tone="warn" title="Do not include patient information">
                  <p>
                    Do not submit medical records, patient images, identifiable medical details or confidential research data. This form
                    is for comments about the website and its content only. Do not use it for medical questions or emergencies.
                  </p>
                </Callout>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="I am a… (optional)" htmlFor="fb-role" hint="Used only to group comments. Anonymous is fine.">
                    <SelectInput id="fb-role" value={role} onChange={(e) => setRole(e.target.value)}>
                      {ROLES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                  <Field label="Topic" htmlFor="fb-category" hint={selectedCategory?.hint}>
                    <SelectInput id="fb-category" value={category} onChange={(e) => {
                      const next = e.target.value;
                      setCategory(next);
                      if (next === "technical") setTechnical(true);
                      else if (technical && next !== "technical") setTechnical(false);
                    }}>
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                </div>

                <Field label="What were you trying to accomplish? (optional)" htmlFor="fb-goal" hint="For example: learn how planes work, review the model comparison, check the anatomy explorer for a class.">
                  <TextInput id="fb-goal" type="text" maxLength={300} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Short answer" />
                </Field>

                <fieldset>
                  <legend className="mb-1.5 block text-[12px] font-semibold text-ink">How easy was the platform to navigate? (optional)</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        role="radio"
                        aria-checked={ease === n}
                        onClick={() => setEase(ease === n ? null : n)}
                        className={clsx(
                          "inline-flex min-h-11 items-center rounded border px-3 text-[12.5px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal",
                          ease === n ? "border-teal bg-teal-soft text-ink" : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink",
                        )}
                      >
                        {n} · {EASE_LABELS[n]}
                      </button>
                    ))}
                  </div>
                </fieldset>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Which feature was most helpful? (optional)" htmlFor="fb-helpful">
                    <SelectInput id="fb-helpful" value={helpful} onChange={(e) => setHelpful(e.target.value)}>
                      {HELPFUL.map((h) => (
                        <option key={h.value} value={h.value}>
                          {h.label}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                  <Field label="Would you use this platform again? (optional)" htmlFor="fb-again">
                    <SelectInput id="fb-again" value={again} onChange={(e) => setAgain(e.target.value)}>
                      {AGAIN.map((a) => (
                        <option key={a.value} value={a.value}>
                          {a.label}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                </div>

                <Field label="What was confusing? (optional)" htmlFor="fb-confusing">
                  <TextArea id="fb-confusing" rows={2} maxLength={500} value={confusing} onChange={(e) => setConfusing(e.target.value)} placeholder="Words, controls or ideas that were unclear" />
                </Field>

                <Field label="What would you like added? (optional)" htmlFor="fb-want" hint="For example: more imaging regions, more lessons, a classroom view.">
                  <TextArea id="fb-want" rows={2} maxLength={500} value={wantAdded} onChange={(e) => setWantAdded(e.target.value)} placeholder="Ideas welcome" />
                </Field>

                <div className="rounded border border-line bg-surface2/50 px-3 py-2.5">
                  <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[12.5px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={technical || category === "technical"}
                      onChange={(e) => {
                        setTechnical(e.target.checked);
                        if (e.target.checked) setCategory("technical");
                        else if (category === "technical") setCategory("general");
                      }}
                      className="h-4 w-4"
                    />
                    Report a technical problem (broken image, error message, page that will not load)
                  </label>
                  {technical && (
                    <p className="mt-1 text-[12px] leading-relaxed text-muted">
                      The page path ({typeof window !== "undefined" ? window.location.pathname : "/feedback"}) is noted with your
                      report. Describe what happened in the comments below. Do not paste personal or patient data.
                    </p>
                  )}
                </div>

                <Field
                  label="Comments (required)"
                  htmlFor="fb-message"
                  hint="At least 10 characters. Describe what you were doing, what happened and what you expected. A technical report can go here too."
                >
                  <TextArea
                    id="fb-message"
                    rows={5}
                    maxLength={4000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Your feedback"
                    required
                  />
                </Field>

                <Field
                  label="Contact (optional, private)"
                  htmlFor="fb-contact"
                  hint="An email address or handle only if you want a reply. Anonymous feedback is welcome. Never include a phone number, address or medical information."
                >
                  <TextInput
                    id="fb-contact"
                    type="text"
                    maxLength={120}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="Email or handle (optional)"
                    autoComplete="off"
                  />
                </Field>

                {/* Honeypot: hidden from people and assistive technology; bots fill it. */}
                <div aria-hidden="true" className="absolute left-[-9999px] top-auto h-px w-px overflow-hidden">
                  <label htmlFor="fb-website">Website</label>
                  <input id="fb-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                </div>

                {error && (
                  <p role="alert" className="rounded border border-danger/40 bg-danger-soft px-3 py-2 text-[12.5px] text-ink">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <Button type="submit" variant="primary" disabled={submitting || message.trim().length < 10}>
                    <Send size={13} aria-hidden /> {submitting ? "Sending…" : "Send feedback"}
                  </Button>
                  <span className="text-[11.5px] text-muted">
                    {collector
                      ? "Stored privately on the project server for owner review."
                      : emailReady
                        ? "This edition uses email: after you press send, your email app opens with the text ready to send."
                        : "This edition has no server inbox or contact address configured yet: you can copy your response instead."}
                  </span>
                </div>
              </form>
            )}

            {emailFallback && (
              <div className="space-y-3" role="status">
                <Callout tone="info" title="Your response is ready">
                  <p>
                    {emailFallback.mailto
                      ? "Your email app should open with the feedback filled in. If it does not, copy the text and send it to the project contact address."
                      : "This build has no feedback inbox or public contact address configured yet, so the response was not sent automatically. Copy the text below and send it through the channel where you received the OrthoScope link."}
                  </p>
                </Callout>
                <pre className="scroll-thin max-h-72 overflow-auto whitespace-pre-wrap rounded border border-line bg-surface2 p-3 text-[12px] leading-relaxed text-ink">
                  {emailFallback.summary}
                </pre>
                <div className="flex flex-wrap gap-2">
                  {emailFallback.mailto && (
                    <a
                      href={emailFallback.mailto}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-ink px-4 text-[13px] font-semibold text-bg hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                    >
                      <Send size={13} aria-hidden /> Open email app
                    </a>
                  )}
                  <Button type="button" variant="secondary" onClick={() => void copySummary()}>
                    <Copy size={13} aria-hidden /> {copied ? "Copied" : "Copy response"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setEmailFallback(null);
                      setCopied(false);
                    }}
                  >
                    <ChevronLeft size={13} aria-hidden /> Back to the form
                  </Button>
                </div>
                {emailReady && (
                  <p className="text-[12px] text-muted">
                    Contact address: <span className="font-mono text-ink">{CONTACT_EMAIL}</span>
                  </p>
                )}
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-5 lg:col-span-5">
          <Panel title="What happens to your response">
            <ul className="space-y-2.5 text-[12.5px] leading-relaxed text-muted">
              <li><span className="font-medium text-ink">Private by default.</span> Feedback is read only by the project owner and is not shown publicly.</li>
              <li><span className="font-medium text-ink">No medical data.</span> Do not send patient images, records or identifiable health details. Technical problems only need the page path and a short description.</li>
              <li><span className="font-medium text-ink">Spam protection.</span> A hidden field, a minimum fill time and rate limits reduce automated submissions. No browser fingerprint is collected.</li>
              <li><span className="font-medium text-ink">Retention.</span> Feedback is kept only while it is useful for improving the platform; contact details are never published or quoted without permission.</li>
              <li><span className="font-medium text-ink">No endorsement.</span> Sending feedback does not make you a reviewer, partner or endorser, and usability comments are not clinical validation.</li>
            </ul>
          </Panel>
          <Panel title="Other ways to reach us">
            <p className="text-[12.5px] leading-relaxed text-muted">
              Read about the project and its limits on the{" "}
              <Link href="/about" className="font-medium text-accent hover:underline">
                About page
              </Link>
              . For a technical fault, include the page path, what you clicked and what you expected.
            </p>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              {collector
                ? "This edition sends feedback to the project collector configured at build time."
                : emailReady
                  ? `This edition prepares an email to ${CONTACT_EMAIL} in your own mail app.`
                  : "Delivery is not connected in this build yet. The owner needs to configure a collector endpoint or public contact address before release."}
            </p>
            {!collector && !emailReady && (
              <p className="mt-2 rounded border border-warn/40 bg-warn-soft px-2.5 py-2 text-[11.5px] leading-relaxed text-ink">
                <span className="font-semibold">Preview build note:</span> no inbox is connected, so use “Copy response” and send it
                through the channel where you received this link.
              </p>
            )}
          </Panel>
          <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
            <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-teal" aria-hidden />
            Anonymous responses are welcome. You do not need an account, and no sign-in is requested.
          </p>
          <p className="text-[12px] text-muted">
            <Link href="/learn" className="inline-flex min-h-9 items-center gap-1 font-medium text-accent hover:underline">
              Back to lessons <ChevronRight size={12} aria-hidden />
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
