#!/bin/sh
# Start the OrthoScope Research API.
# In demo mode, generate the synthetic fixture on first start when it is missing,
# so the public demonstration has data without any patient images.
set -e

if [ "${ORTHOSCOPE_AUTO_SYNTHETIC:-1}" = "1" ] && [ ! -d data/synthetic/mrnet_synthetic_v1/train ]; then
  echo "[entrypoint] synthetic fixture missing; generating it (no patient data involved)"
  python -m research.data.synthetic --config configs/synthetic_mrnet.yaml \
    --train 90 --val 40 --test 40 --slices 12 --size 128 --seed 7 --missing-plane-rate 0.07 --force \
    || echo "[entrypoint] WARNING: synthetic generation failed"
  python -m research.prepare_data --config configs/synthetic_mrnet.yaml --full \
    || echo "[entrypoint] WARNING: dataset summary failed"
fi

exec uvicorn backend.main:app --host 0.0.0.0 --port 8000
