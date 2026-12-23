# OrthoScope Slice atlas data (owner preview only)

This folder holds the **read-only anatomical atlas layer** that sits beside the
synthetic knee MRI exercise. It is separate from the verified knee explanation
pipeline and never feeds AI models, training data or measurements.

- `manifest.json` — the separate atlas manifest. Each entry lists its stable id,
  title, kind, array shape, starting cursor and axis, source URL, source and pack
  SHA-256 checksums, byte count, mapped anatomy ids, attribution, change notice,
  review state, license evidence and public-display decision.
- `packs/*.gz` — display derivatives (gzip-compressed uint8 volumes), not
  originals. No NIfTI, STL, PLY, DICOM, weights or patient identifiers are kept
  here.
- `licenses/` — attribution and licence texts kept with the derivatives:
  Apache-2.0, the OpenHands credit and CC BY-SA 4.0.

## Status

Everything here is **private, owner-preview only**. `public_display` is
`private` for all seven entries and `preview_allowed` is `true` so the private
preview build can stage them. Unknown rights stay private. The build switch in
`scripts/build_static_education.py` (`--atlas-preview`) is off by default; the
default public build contains no atlas route, asset or pack byte.

No qualified reader has reviewed landmarks, orientation, naming or image quality
for teaching yet. The CT examples come from repository test reference volumes
whose software licence does not by itself establish patient-image clearance. The
foot mesh's original terms are not confirmed. The OpenHands finger derivatives
are CC BY-SA 4.0 with attribution and a change notice. Review
`configs/atlas_candidates.json` and `docs/atlas.md` for the source research,
blocked permissions and remaining gaps.

## Rendering contract

- Fetch only the selected pack. Verify SHA-256 in the browser **before**
  decoding. Decode with `DecompressionStream("gzip")` when available. Never skip
  verification.
- Volume layout: one uint8 array in C order with offset
  `(x * ny + y) * nz + z`. Axis 0 = sagittal / end, axis 1 = coronal / side,
  axis 2 = axial / top. Vertical display is inverted. Indexing is 0-based
  internally and 1-based on screen. One shared XYZ cursor drives all three views.
- CT packs are 8-bit grayscale display derivatives only: no HU values, no
  measurements, no sharpening, no overlays, no AI. The three planes are
  reformats of one scan.
- Model packs are categorical component ids, not tissue density. Labels (End,
  Side, Top) are relative to the stored array. No patient orientation, AI,
  segmentation, lesion, confidence or measurement is shown.
- Default window: the chest CT has fine isotropic voxels; the lower-spine volume
  is coarser. Do not sharpen or invent detail.
- `.gz` packs must be served as opaque `application/octet-stream` with **no**
  `Content-Encoding: gzip` header. The private full-app route handler and the
  staged static files do this.

## Verify and stage

```sh
python scripts/verify_atlas.py --check
python scripts/verify_atlas.py --stage frontend/public/atlas-data
python scripts/build_static_education.py --skip-export --atlas-preview \
  --out-dir public-demo/atlas-preview-build --report public-demo/atlas-preview-build-report.json
```

The build script stages only verified preview files, cleans them afterwards even
after a failure, and checks both the atlas route allowlist and the absence of
atlas content from the default public build.

## Adding or replacing a source

New scans need a separately reviewed import: record the source record and
licence, confirm the right to redistribute display derivatives, run orientation,
units, intensity, spacing and privacy checks, keep original files outside this
repository, and write the new checksums into `manifest.json` after verifying the
pack. Never edit a checksum to make a build pass.
