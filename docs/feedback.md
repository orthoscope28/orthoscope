# Feedback and scientific review

> **See also [analytics-access.md](analytics-access.md) and [feature-status.md](feature-status.md).** In the December 2026 public static build, `/feedback/` exists with structured questions and an honest copy fallback (email only when a contact address is configured); stored feedback works only in the full FastAPI app. Check the feedback page for the exact behavior shown to visitors.


OrthoScope Research invites professors, researchers, clinicians, students and other visitors to review the platform and report problems, gaps and ideas. Feedback is a review channel. It is **not** clinical validation, endorsement or evidence of performance.

## Giving feedback (`/feedback`)

The feedback form is open to everyone. No account is needed, and anonymous participation is allowed. Fields:

| Field | Required | Notes |
| --- | --- | --- |
| `category` | yes | `feature`, `scientific`, `usability`, `evaluation`, `application` or `other` |
| `message` | yes | 10–4,000 characters |
| `role` | no | Up to 60 characters, for example "medical student". Free text, optional |
| `background` | no | Up to 120 characters, for example field or specialty |
| `contact` | no | Up to 120 characters. Stored as provided, only so the owner can reply |

The form shows the following guidance:

- **Do not submit patient information, medical records or confidential research data.** Feedback is for opinions about the platform.
- Individual feedback is **private by default**. Only the platform owner can read it.
- Reviewers are not named or quoted publicly without their permission.
- Feedback is not treated as clinical validation or endorsement.

Successful submission returns `201` with `{ "ok": true, "id": …, "status": "received", "message": "…" }`. Rate limit: 20 submissions per hour per client address by default (`ORTHOSCOPE_RATE_LIMIT_FEEDBACK_PER_HOUR`).

### Review prompts

The form and the About page list the dimensions the owner finds most useful:

- ease of navigating the platform,
- clarity of imaging presentation,
- clarity of research outputs,
- potential research or educational applications,
- missing functionality,
- scientific or technical concerns,
- overall usability.

## Review workflow (owner only)

The owner console `/admin` has a Feedback tab. It lists entries newest first, filters by status and category, and lets the owner change the status. Statuses:

| Status | Meaning |
| --- | --- |
| `received` | New entry; default for every submission |
| `under_review` | The owner is checking or discussing it |
| `implemented` | A change was made because of it (mention the release in the note you keep yourself) |
| `declined` | Not planned, with a reason kept in the owner's records |

Endpoints (all require `X-Owner-Token` matching `ORTHOSCOPE_OWNER_TOKEN`):

- `GET /api/owner/feedback?status=&category=&limit=&offset=`
- `PATCH /api/owner/feedback/{id}` with `{ "status": "..." }`
- `GET /api/owner/feedback/export?format=csv|json&status=`

Export columns: `id, category, status, role, background, message, contact, created_at, updated_at`.

### Schema

The `feedback` table in `data/orthoscope.db` holds `id`, `category`, `message`, `role`, `contact`, `background`, `status`, `created_at`, `updated_at`. The v2 migration adds `background`, `status` (default `received`) and `updated_at` to an existing table without touching earlier rows.

## Privacy and retention

- Feedback is private to the owner. It is not shown on any public page, API response or export.
- Do not publish or quote a reviewer without their permission. Do not name reviewers in a way that implies endorsement.
- Contact details are stored only because the reviewer chose to provide them. Delete a row if the reviewer asks.
- Feedback rows live in `data/orthoscope.db`, which is gitignored. They are not in the source repository.

## How feedback differs from scientific review

Feedback helps improve usability, documentation and priorities. It is not a controlled study. Claims such as "reviewed by 10 experts" require permission and a record of who reviewed what. Keep that record separately, and describe feedback honestly as informal input.
