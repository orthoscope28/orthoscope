# Anatomy registry and explorer

OrthoScope Research describes musculoskeletal anatomy with a machine-readable registry: `configs/anatomy.json`. The loader and validation helpers live in `research/anatomy.py`. The API serves the registry at `GET /api/anatomy` and `GET /api/anatomy/{structure_id}`. The web view is at `/anatomy`.

Nothing in the registry is a claim of clinical capability. It exists to answer three questions for a visitor:

1. Which structures does OrthoScope describe, and how do they relate?
2. Which datasets and models cover a structure in this deployment?
3. Where can I see an example, if one exists?

> For research and educational purposes only. Not intended for medical diagnosis, clinical decision-making, or treatment recommendations.

## What the registry contains

Each entry is one of four kinds:

| Kind | Meaning | Example |
| --- | --- | --- |
| `bone` | A single bone that is a useful unit for imaging research | `femur`, `scaphoid` |
| `joint` | An articulation between bones | `knee_joint`, `wrist` |
| `group` | A set of structures that datasets label together | `carpals` as a region, `cervical_spine` (C1–C7), `hand_phalanges` |
| `soft_tissue` | Non-bone structure with its own entry | `menisci`, `ligaments`, `cartilage`, `tendons`, `intervertebral_discs` |

The registry has **54 entries** across four regions:

- **Axial skeleton** (`axial_skeleton`): vertebral column (spine), skull, mandible, cervical spine (C1–C7), thoracic spine (T1–T12), lumbar spine (L1–L5), sacrum, coccyx, ribs, sternum.
- **Upper extremity** (`upper_extremity`): clavicle, scapula, shoulder joint, humerus, elbow joint, radius, ulna, wrist, the eight carpal bones individually, hand, thumb, metacarpals, hand phalanges.
- **Lower extremity** (`lower_extremity`): pelvis, ilium, ischium, pubis, hip joint, femur, knee joint, patella, tibia, fibula, ankle joint, foot, talus, calcaneus, navicular, cuboid, cuneiforms, metatarsals, toe phalanges.
- **Soft-tissue structures** (`soft_tissue`): tendons, ligaments, cartilage, menisci, intervertebral discs.

### Why 54 entries and not 206 bones

The human skeleton has about 206 bones. Listing each one would suggest a level of coverage that does not exist. The registry therefore uses the unit that is meaningful for imaging research:

- Bones that are commonly a target of imaging or segmentation get their own entry (for example `femur`, `scaphoid`, `calcaneus`).
- Small bones that are labelled together in practice are grouped (`carpals` are listed individually because wrist models and datasets name them; `cuneiforms` stay one group; finger and toe phalanges are grouped into `hand_phalanges` and `toe_phalanges`).
- The spine is a hierarchy: `vertebral_column` has children `cervical_spine`, `thoracic_spine`, `lumbar_spine`, `sacrum` and `coccyx`. Each group names its levels in the description. It is not expanded into 24 near-identical entries.

## Entry fields

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | string | Stable lowercase identifier, used in API calls and links |
| `name` | string | Display name |
| `latin_name` | string or null | Latin name where it is standard |
| `kind` | `bone \| joint \| group \| soft_tissue` | See table above |
| `region` | region id | One of the four regions in `regions` |
| `parent` | structure id or null | Parent structure in the hierarchy (for example `cervical_spine` → `vertebral_column`) |
| `aliases` | string list | Search terms (for example `"knee"`, `"ACL"`) |
| `laterality` | `paired \| midline` | Whether the structure occurs on both sides |
| `datasets` | dataset id list | Registry dataset ids whose `anatomy_structures` include this entry (informational) |
| `models` | anatomy-region tag list | Region tags used to match registered models |
| `description` | string | Short anatomical description |
| `background` | string | Research context (which datasets or tasks concern this structure) |
| `limitations` | string | What the entry does not cover |

The top level of the file holds `schema_version`, `disclaimer`, `regions`, `coverage_statuses` and `structures`.

Validation (`research/anatomy.py: validate_registry`) checks that every `parent` exists, every `region` is declared, and `kind` and `laterality` use allowed values. The API returns `500` if the checked-in registry is malformed; the test suite checks the file so this does not happen in a release.

## Coverage status is computed, not typed in

The API computes the coverage status of each structure from real local state at request time. It reads the dataset registry (installed counts), the registered models and `configs/anatomy.json`.

| Status | Meaning |
| --- | --- |
| `research_imaging` | A dataset with this structure is installed locally. |
| `model_available` | Models are registered for the structure, but no installed dataset covers it. |
| `dataset_adapter_ready` | An adapter exists in the codebase (MRNet, MURA); the data is not installed. |
| `dataset_identified` | A registry dataset covers the structure; integration is pending. |
| `anatomy_reference_only` | Nothing in the deployment covers it. Orientation only. |

Rules, in order:

1. If a matched dataset is installed → `research_imaging`. If the only installed dataset is the synthetic fixture, the summary says so explicitly ("Installed synthetic fixture only …; no patient data").
2. Else if matched models are registered → `model_available`.
3. Else if a matched dataset has an implemented adapter → `dataset_adapter_ready`.
4. Else if any registry dataset covers it → `dataset_identified`.
5. Else → `anatomy_reference_only`.

Example cases are attached only when installed imaging covers the structure. They come from the public demonstration dataset (synthetic fixture) when one exists. No case is shown for a structure without installed data.

## Honest coverage today

In the default deployment (the synthetic MRNet-format knee fixture plus the 15 registered suite models):

- **Knee** (`knee_joint`, `femur`, `tibia`, `fibula`, `patella`, `menisci`, `ligaments`, already-covered lower-extremity structures matched to `mrnet`/`synthetic_mrnet`) is the only region with installed imaging, and that imaging is **synthetic**. Results validate the software, not real anatomy.
- **Upper extremity** and the **spine** show `dataset_adapter_ready` (MURA, adapter implemented, data not installed) or `dataset_identified` (FracAtlas, VerSe, RibFrac, GRAZPEDWRI-DX, TotalSegmentator; integration pending).
- **All other structures** are `anatomy_reference_only`: they exist for orientation and carry no imaging, model or diagnosis.

The API exposes totals in `stats` (`structures`, `regions`, `with_research_imaging`, `with_models`, `with_adapter`). The web page shows those totals from the live response, not from fixed text.

## The explorer (`/anatomy`)

- **Schematic body map.** An original SVG diagram with clickable regions (axial skeleton, upper extremity, lower extremity, soft tissues). It is a navigation sketch, not an anatomical atlas. An anterior/posterior toggle switches between two sketches and shows paired structures from the front or back.
- **Search.** Filters by name, alias or Latin name.
- **Region and kind filters.** Narrow the list to one region or to bones, joints, groups or soft tissues.
- **Detail panel.** Shows the selected structure: coverage status and summary, datasets with modality and integration status, registered models (with `synthetic` flag), example cases (links to `/workspace?case=…`), related structures (parent and children) and the research background.

## Adding a structure

1. Edit `configs/anatomy.json`. Give the new entry a unique `id`, a `region`, a valid `kind`, `laterality` and a `parent` if it belongs to a hierarchy.
2. Add search terms in `aliases`. Add the region tag to `models` only if a model family in `research/tasks.py` targets that region.
3. If registry datasets cover it, add its `id` to the `anatomy_structures` list of those entries in `configs/dataset_registry.json`.
4. Run `pytest`. The registry validation test checks the file.

Do not add status fields to the JSON. Status comes from installed state, so the file cannot claim coverage that the deployment does not have.
