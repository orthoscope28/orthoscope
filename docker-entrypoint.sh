#!/bin/sh
# Start the OrthoScope Research API.
#
# 1. Seed precomputed synthetic-only demo artifacts (no weights, no datasets) when the
#    image was built with a verified public-demo bundle. Every file hash in MANIFEST.json
#    is checked before anything is copied; existing files in mounted volumes are never
#    overwritten; a partial or corrupt bundle is rejected with an actionable message and
#    the API still starts with the existing data.
# 2. In demo mode, generate the synthetic fixture on first start when it is missing, so
#    the public demonstration has data without any patient images.
set -e

PYTHON_BIN="${PYTHON_BIN:-python}"
if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
  PYTHON_BIN=python3
fi

EXPERIMENTS_DIR="${ORTHOSCOPE_EXPERIMENTS_DIR:-experiments}"
MODELS_DIR="${ORTHOSCOPE_MODELS_DIR:-models}"
PUBLIC_DEMO_DIR="${ORTHOSCOPE_PUBLIC_DEMO_DIR:-public-demo}"
SEED_SCRIPT="${ORTHOSCOPE_SEED_SCRIPT:-scripts/seed_public_demo.py}"

if [ -d "$PUBLIC_DEMO_DIR" ] && [ -f "$PUBLIC_DEMO_DIR/MANIFEST.json" ]; then
  if [ -f "$SEED_SCRIPT" ]; then
    echo "[entrypoint] verifying and seeding public demo artifacts (synthetic only)"
    if "$PYTHON_BIN" "$SEED_SCRIPT" --bundle "$PUBLIC_DEMO_DIR" --experiments-dir "$EXPERIMENTS_DIR" --models-dir "$MODELS_DIR"; then
      echo "[entrypoint] public demo seeding finished"
    else
      seed_rc=$?
      if [ "$seed_rc" = "3" ]; then
        echo "[entrypoint] WARNING: public demo bundle failed verification (partial or modified). Nothing was copied from it."
      else
        echo "[entrypoint] WARNING: public demo copy failed (exit $seed_rc); some files may be missing. Existing data is unchanged."
      fi
      echo "[entrypoint] Rebuild the image after: python scripts/prepare_public_demo.py"
    fi
  else
    echo "[entrypoint] WARNING: $PUBLIC_DEMO_DIR/MANIFEST.json exists but $SEED_SCRIPT is missing; skipping demo seeding"
  fi
elif [ -d "$PUBLIC_DEMO_DIR" ] && [ -n "$(ls -A "$PUBLIC_DEMO_DIR" 2>/dev/null)" ]; then
  echo "[entrypoint] WARNING: $PUBLIC_DEMO_DIR has no MANIFEST.json; skipping demo seeding (rebuild it with scripts/prepare_public_demo.py)"
fi

if [ "${ORTHOSCOPE_AUTO_SYNTHETIC:-1}" = "1" ] && [ ! -d data/synthetic/mrnet_synthetic_v1/train ]; then
  echo "[entrypoint] synthetic fixture missing; generating it (no patient data involved)"
  "$PYTHON_BIN" -m research.data.synthetic --config configs/synthetic_mrnet.yaml \
    --train 90 --val 40 --test 40 --slices 12 --size 128 --seed 7 --missing-plane-rate 0.07 --force \
    || echo "[entrypoint] WARNING: synthetic generation failed"
  "$PYTHON_BIN" -m research.prepare_data --config configs/synthetic_mrnet.yaml --full \
    || echo "[entrypoint] WARNING: dataset summary failed"
fi

# Quick-profile fixture (64 px, at most 6 model slices). A quick-only demo bundle needs this exact
# fixture so retained indices, input stacks and model maps verify together; it is separate from the
# full suite and never counted as a full-suite dataset when full runs are present.
if [ "${ORTHOSCOPE_AUTO_SYNTHETIC:-1}" = "1" ] && [ ! -d data/synthetic/mrnet_quick_v1/train ]; then
  echo "[entrypoint] quick synthetic fixture missing; generating it (no patient data involved)"
  "$PYTHON_BIN" -m research.data.synthetic --config configs/synthetic_mrnet_quick.yaml \
    --train 30 --val 12 --test 12 --slices 8 --size 64 --seed 7 --missing-plane-rate 0.07 --force \
    || echo "[entrypoint] WARNING: quick synthetic generation failed"
  "$PYTHON_BIN" -m research.prepare_data --config configs/synthetic_mrnet_quick.yaml \
    || echo "[entrypoint] WARNING: quick dataset summary failed"
fi

exec uvicorn backend.main:app --host 0.0.0.0 --port "${PORT:-8000}"
