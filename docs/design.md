# Design system (v2)

OrthoScope Research is a scientific instrument, not a marketing site. The interface should help a researcher read an image, check a number and compare two runs with as little visual noise as possible.

## Principles

- **Data first.** Numbers, images and labels carry the visual weight. Decoration does not.
- **Quiet chrome.** Thin dividers separate sections. Most surfaces are not wrapped in a card.
- **One accent.** A restrained teal marks the active item, links and focus. Colour is not used to decorate.
- **Honest states.** Missing data, synthetic data and research-only status are visible on the screen where they matter.
- **Desktop workstation first, responsive everywhere.** The imaging workspace targets a large screen. Every page also works on a tablet and a phone.

## Palette

| Role | Light | Dark | Use |
| --- | --- | --- | --- |
| Paper (`--bg`) | warm off-white | near-black slate | Page background |
| Surface (`--surface`) | white | dark slate | Panels and tables |
| Ink (`--text`) | charcoal | soft white | Headings and values |
| Muted (`--text-muted`) | slate | blue-grey | Supporting text |
| Line (`--border`) | light grey | slate | Dividers and borders |
| Teal (`--teal`) | deep teal | light teal | Accent, active state, focus |
| Canvas (`--canvas`) | always dark | always dark | Imaging viewport |

The imaging canvas stays dark in both themes, because a dark surround helps the eye read grey-scale anatomy. The theme toggle is in the sidebar (`ThemeToggle`). The choice is stored in `localStorage` under `orthoscope-theme`, and the layout applies it before first paint.

Colours are defined once as CSS custom properties in `frontend/app/globals.css` and exposed to Tailwind through `@theme inline`. Components use the semantic names (`bg-surface`, `text-ink`, `border-line`, `text-teal`), not hex values.

## Typography

- **Display and headings** (`font-display`): a serif stack. Used for page titles and section headings.
- **Body** (`font-sans`): the system sans-serif stack.
- **Metadata** (`font-mono`): monospaced type for experiment IDs, model identifiers, measurements, hashes and code.

Numbers in tables use `tnum` (tabular figures) so columns align.

## Shape and spacing

- Corner radius: 4–6 px (`rounded` or `rounded-md`). Large rounded cards are not used.
- Shadows: only one soft shadow token (`--shadow-card`), used for floating layers such as tooltips or overlays. Panels use borders, not shadows.
- Dividers: `border-line` rules between sections.
- Badges: short text labels for status only (for example `synthetic`, `split`, experiment status). They are not used as decoration.
- Icons: a small set from `lucide-react`, 14–16 px, only where they help a control read faster.

## Layout and navigation

The sidebar is compact (icon plus label, grouped). Navigation:

- Overview `/`
- Anatomy Explorer `/anatomy`
- Imaging Workspace `/workspace`
- Dataset Library `/datasets`
- Experiments `/experiments`
- Model Registry `/registry`
- Model Comparison `/compare`
- Validation `/validation`
- Research Documentation `/docs`
- About `/about`

Secondary links in the sidebar footer: Glossary `/glossary`, Feedback `/feedback`. The owner console `/admin` is not listed in the public navigation; it is reached by direct link and requires the owner token.

On screens below `lg`, the sidebar becomes a top bar with a drawer. The drawer traps focus, closes on `Escape` and returns focus to the menu button.

## Shared components

| Component | File | Role |
| --- | --- | --- |
| `Panel` | `frontend/components/ui/Panel.tsx` | Section with optional title row and a divider under the header |
| `PageHeader` | `frontend/components/ui/PageHeader.tsx` | Eyebrow, serif page title, subtitle and action buttons |
| `StatCard` | `frontend/components/ui/StatCard.tsx` | One headline number with a small label and hint |
| `Button` | `frontend/components/ui/Button.tsx` | Primary, secondary, ghost, subtle and danger variants |
| `Badge`, `DomainBadges` | `frontend/components/ui/*` | Status labels (`synthetic`, split, experiment status) |
| `Callout` | `frontend/components/ui/Callout.tsx` | Short note for status, warning or data-access messages |
| `States` | `frontend/components/ui/States.tsx` | Loading, empty and error states |
| `ChartKit` | `frontend/components/charts/ChartKit.tsx` | Shared chart colours, tooltips and legends |
| `Viewer` | `frontend/components/viewer/*` | Slice viewport, controls and explanation overlay |

When you add a page, reuse these components and the semantic colour names. Do not add a new card style or a second accent colour.

## Imaging workspace rules

- The viewport takes most of the width. Case list and metadata sit in narrower side columns.
- Controls depend on the modality. A single radiograph does not show MRI slice-only controls.
- Raw and preprocessed views are separate toggles, so the effect of preprocessing is visible.
- Grad-CAM heatmaps, attention weights and reference labels are labelled with what they are. A heatmap is never described as proof of where an injury is located.
- The synthetic label stays visible whenever the displayed data is synthetic.

## Accessibility

- Every interactive control has a text label or `aria-label`, and visible focus (`:focus-visible`).
- A "Skip to main content" link is the first element in the page.
- Colour is never the only signal: statuses also carry text.
- `prefers-reduced-motion` disables shimmer and transition animations.

## Schematic anatomy map

The Anatomy Explorer uses an original schematic body map built from simple SVG shapes. It is a navigation aid, not an anatomical atlas. It makes no claim of medical accuracy, and the page says so.
