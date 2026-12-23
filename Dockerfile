# OrthoScope Research API image (research pipeline + FastAPI backend)
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# CPU-only PyTorch first, then the remaining pinned-minimum dependencies
RUN pip install --index-url https://download.pytorch.org/whl/cpu torch
COPY requirements.txt ./
RUN pip install -r requirements.txt

COPY research ./research
COPY backend ./backend
COPY configs ./configs
COPY docs ./docs
# Optional synthetic-only demo artifacts prepared with scripts/prepare_public_demo.py.
# Without them, the container still runs; experiment pages show their empty states.
COPY public-demo ./public-demo
COPY scripts/seed_public_demo.py ./scripts/seed_public_demo.py
COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh && mkdir -p data experiments models

RUN useradd -m -u 10001 appuser && chown -R appuser:appuser /app
USER appuser

# Hosts such as Render, Railway and Fly.io set PORT at runtime; the entrypoint honours it.
EXPOSE 8000
CMD ["./docker-entrypoint.sh"]
