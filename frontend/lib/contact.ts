/**
 * Optional integration endpoints for the static public edition.
 *
 * Freebuff Sites serves static files and a Worker only: there is no database on
 * that host. Analytics events and on-site feedback are sent only when these
 * build-time values are set to an HTTPS collector (see docs/analytics-access.md).
 * Unset values keep the public edition tracking-free; the feedback page then
 * offers an email fallback when a contact address is configured.
 */

function clean(value: string | undefined): string {
  return (value || "").trim().replace(/\/+$/, "");
}

export const CONTACT_EMAIL = (process.env.NEXT_PUBLIC_CONTACT_EMAIL || "").trim();
export const ANALYTICS_ENDPOINT = clean(process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT);
export const FEEDBACK_ENDPOINT = clean(process.env.NEXT_PUBLIC_FEEDBACK_ENDPOINT);

const STATIC_BUILD = process.env.NEXT_PUBLIC_EDUCATION_STATIC === "1";

/** True when a public static build can send analytics events to a configured collector. */
export function analyticsEndpointUrl(): string | null {
  if (ANALYTICS_ENDPOINT) return `${ANALYTICS_ENDPOINT}/api/analytics/events`;
  if (!STATIC_BUILD) return "/api/analytics/events";
  return null;
}

/** True when the public edition has a working server-side feedback collector. */
export function feedbackCollectorUrl(): string | null {
  if (FEEDBACK_ENDPOINT) return `${FEEDBACK_ENDPOINT}/api/feedback`;
  if (!STATIC_BUILD) return "/api/feedback";
  return null;
}

export function feedbackEmailConfigured(): boolean {
  return CONTACT_EMAIL.length > 0 && CONTACT_EMAIL.includes("@");
}
