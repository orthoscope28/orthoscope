# OrthoScope Research web interface (Next.js 15)
FROM oven/bun:1 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* values are inlined into the browser bundle at build time.
# The feedback/About contact email defaults to the public project address; override it
# with --build-arg NEXT_PUBLIC_CONTACT_EMAIL=... (runtime env alone will not change it).
ARG NEXT_PUBLIC_CONTACT_EMAIL=orthoscope28@gmail.com
ARG NEXT_PUBLIC_ANALYTICS_ENDPOINT=
ARG NEXT_PUBLIC_FEEDBACK_ENDPOINT=
ENV NEXT_PUBLIC_CONTACT_EMAIL=$NEXT_PUBLIC_CONTACT_EMAIL \
    NEXT_PUBLIC_ANALYTICS_ENDPOINT=$NEXT_PUBLIC_ANALYTICS_ENDPOINT \
    NEXT_PUBLIC_FEEDBACK_ENDPOINT=$NEXT_PUBLIC_FEEDBACK_ENDPOINT
# Page metadata, the sitemap and robots.txt derive the public origin from the request
# host, so no build-time site URL is required. Set SITE_URL at runtime to pin a domain.
RUN bun run build

ENV NODE_ENV=production \
    BACKEND_URL=http://api:8000
# API calls are proxied at request time by app/api/[...path]/route.ts using BACKEND_URL.
# `next start` listens on $PORT when the host sets one (default 3000) and on 0.0.0.0.
EXPOSE 3000
CMD ["bun", "run", "start"]
