"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { Callout } from "@/components/ui/Callout";
import { Field, SelectInput, TextArea, TextInput } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { ApiError, apiFetch } from "@/lib/api";
import type { FeedbackResponse } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { usePageView } from "@/lib/hooks";

const CATEGORIES: Array<{ value: string; label: string; hint: string }> = [
  { value: "usability", label: "Usability", hint: "Navigating the platform, clarity of screens, wording" },
  { value: "scientific", label: "Scientific or technical concern", hint: "Method, metrics, statistics, interpretation, limitations" },
  { value: "evaluation", label: "Research or educational use", hint: "How you would use it in teaching or research" },
  { value: "feature", label: "Feature request or missing function", hint: "Something that would help your work" },
  { value: "application", label: "Application or collaboration", hint: "Ideas for studies, datasets or review" },
  { value: "other", label: "Other", hint: "Anything else" },
];

const ROLES: Array<{ value: string; label: string }> = [
  { value: "", label: "Prefer not to say" },
  { value: "student", label: "Student" },
  { value: "medical_student", label: "Medical student" },
  { value: "researcher", label: "Researcher or academic" },
  { value: "clinician", label: "Clinician or physician" },
  { value: "educator", label: "Educator" },
  { value: "other", label: "Other" },
];

const MAX_MESSAGE = 4000;
const MIN_MESSAGE = 10;

export default function FeedbackPage() {
  usePageView("feedback");

  const [category, setCategory] = useState("usability");
  const [role, setRole] = useState("");
  const [background, setBackground] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ id: number | null; message: string; at: string } | null>(null);

  const trimmed = message.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < MIN_MESSAGE;
  const canSubmit = trimmed.length >= MIN_MESSAGE && trimmed.length <= MAX_MESSAGE && !submitting;

  const selectedCategory = CATEGORIES.find((c) => c.value === category);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) {
      setError(`Please write at least ${MIN_MESSAGE} characters.`);
      setErrorCode(null);
      return;
    }
    setSubmitting(true);
    setError(null);
    setErrorCode(null);
    try {
      const payload: Record<string, string> = { category, message: trimmed };
      if (role) payload.role = role;
      if (background.trim()) payload.background = background.trim().slice(0, 120);
      if (contact.trim()) payload.contact = contact.trim().slice(0, 120);
      const res = await apiFetch<FeedbackResponse>("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setSuccess({ id: res.id ?? null, message: res.message || "Your feedback was stored for owner review.", at: new Date().toISOString() });
      setMessage("");
      setContact("");
      setBackground("");
      // Count only successful submissions.
      void import("@/lib/analytics").then((m) => m.track("feedback_submit", "feedback", { category }, { engaged: true }));
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
        setErrorCode(err.code);
      } else {
        setError(err instanceof Error ? err.message : "The feedback could not be sent.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Review and suggestions"
        title="Feedback"
        subtitle="OrthoScope Research improves through feedback from students, researchers, educators and clinicians. Tell us what is unclear, wrong or missing. Anonymous responses are welcome."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 xl:col-span-7">
          <Panel title="Send feedback" subtitle="Individual responses are private by default and are read only by the platform owner.">
            {success && (
              <Callout tone="success" title="Feedback received">
                <p>{success.message}</p>
                <p className="mt-1 font-mono text-[11px] text-muted">
                  Reference #{success.id ?? "—"} · {fmtDateTime(success.at)}
                </p>
                <p className="mt-1.5 text-xs">
                  <button type="button" className="text-accent underline" onClick={() => setSuccess(null)}>
                    Send another response
                  </button>
                </p>
              </Callout>
            )}

            {!success && (
              <form onSubmit={submit} className="space-y-4" noValidate>
                <Callout tone="warn" title="Do not include patient information">
                  <p>
                    Do not submit patient information, medical records, images of patients or confidential research data. This form is for comments about the platform only. Feedback is not clinical validation and is not a medical endorsement.
                  </p>
                </Callout>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Category" htmlFor="fb-category" hint={selectedCategory?.hint}>
                    <SelectInput id="fb-category" value={category} onChange={(e) => setCategory(e.target.value)}>
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                  <Field label="Your background (optional)" htmlFor="fb-role" hint="Used only to group comments. Anonymous is fine.">
                    <SelectInput id="fb-role" value={role} onChange={(e) => setRole(e.target.value)}>
                      {ROLES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                </div>

                <Field
                  label="Field, specialty or level (optional)"
                  htmlFor="fb-background"
                  hint="For example: biomedical engineering undergraduate, sports medicine fellow, radiology resident. Maximum 120 characters."
                >
                  <TextInput
                    id="fb-background"
                    type="text"
                    maxLength={120}
                    value={background}
                    onChange={(e) => setBackground(e.target.value)}
                    placeholder="Optional"
                    autoComplete="off"
                  />
                </Field>

                <Field
                  label="Comment"
                  htmlFor="fb-message"
                  hint={`${MIN_MESSAGE}–${MAX_MESSAGE} characters. Current: ${trimmed.length}. Describe what you tried, what you expected and what happened.`}
                  error={tooShort ? `Please write at least ${MIN_MESSAGE} characters.` : undefined}
                >
                  <TextArea
                    id="fb-message"
                    required
                    minLength={MIN_MESSAGE}
                    maxLength={MAX_MESSAGE}
                    rows={8}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="For example: on the comparison page the confidence interval note is clear, but I could not find how the threshold was chosen."
                  />
                </Field>

                <Field
                  label="Contact (optional)"
                  htmlFor="fb-contact"
                  hint="Only if you agree to be contacted about this comment. It is stored privately and never shown publicly."
                >
                  <TextInput
                    id="fb-contact"
                    type="text"
                    maxLength={120}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="Email or name"
                    autoComplete="off"
                  />
                </Field>

                {error && (
                  <div role="alert" className="rounded border border-danger/40 bg-danger-soft px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                    <div className="font-semibold">Feedback was not sent</div>
                    <div className="mt-0.5">{error}</div>
                    {errorCode && <div className="mt-1 font-mono text-[11px] text-muted">code: {errorCode}</div>}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
                  <Button type="submit" variant="primary" disabled={!canSubmit}>
                    {submitting ? "Sending…" : "Send feedback"}
                  </Button>
                  <span className="text-[11px] text-muted">No account is needed. Please do not include patient data.</span>
                </div>
              </form>
            )}
          </Panel>
        </div>

        <div className="space-y-5 lg:col-span-5 xl:col-span-5">
          <Panel title="How your feedback is handled">
            <ul className="space-y-2.5 text-[13px] leading-relaxed text-ink">
              <li className="border-l-2 border-teal pl-3">
                <span className="font-semibold">Private by default.</span> Each response is stored on the server for the platform owner and is not shown publicly.
              </li>
              <li className="border-l-2 border-line-strong pl-3">
                <span className="font-semibold">Review status.</span> The owner tracks each item as received, under review, implemented or declined. Reviewers are not named or quoted publicly without permission.
              </li>
              <li className="border-l-2 border-line-strong pl-3">
                <span className="font-semibold">Not a validation claim.</span> Informal comments are not clinical validation, scientific peer review or an endorsement. They are user experience notes.
              </li>
              <li className="border-l-2 border-line-strong pl-3">
                <span className="font-semibold">No patient data.</span> Never describe a real patient, attach records or paste confidential research data. Such submissions will be removed.
              </li>
              <li className="border-l-2 border-line-strong pl-3">
                <span className="font-semibold">Minimal analytics.</span> A successful submission is counted as one anonymous event (category only). No name, email or IP address is stored with usage events.
              </li>
            </ul>
          </Panel>

          <Panel title="Good feedback to give">
            <p className="text-[13px] leading-relaxed text-muted">
              Specific comments help most. Try these tasks first:
            </p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[13px] leading-relaxed text-ink">
              <li>Open the <Link href="/workspace" className="text-accent hover:underline">Imaging Workspace</Link> and look at one synthetic knee examination. Is it clear that the images are computer-generated?</li>
              <li>Find the knee on the <Link href="/anatomy" className="text-accent hover:underline">Anatomy Explorer</Link>. Does the coverage status match what is actually installed?</li>
              <li>On the <Link href="/compare" className="text-accent hover:underline">Model Comparison</Link> page, can you tell whether attention pooling beat mean pooling, and how sure the data lets you be?</li>
              <li>Read one <Link href="/registry" className="text-accent hover:underline">model card or registry entry</Link>. Are the limitations easy to find?</li>
              <li>Check the <Link href="/docs" className="text-accent hover:underline">methodology and validation notes</Link>. Is anything overstated?</li>
            </ol>
          </Panel>

          <Panel title="What happens next">
            <p className="text-[13px] leading-relaxed text-muted">
              Feedback is read by the project maintainer. Useful items become fixes, documentation changes or clearly stated limitations. You do not need an account, and you will not be added to any mailing list.
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">
              See how feedback is handled, and what usage counts are collected, on the{" "}
              <Link href="/about" className="text-accent hover:underline">About page</Link>.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
