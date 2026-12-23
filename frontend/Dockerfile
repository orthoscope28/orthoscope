# OrthoScope Research web interface (Next.js 15)
FROM oven/bun:1 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Page metadata, the sitemap and robots.txt derive the public origin from the request
# host, so no build-time site URL is required. Set SITE_URL at runtime to pin a domain.
RUN bun run build

ENV NODE_ENV=production \
    BACKEND_URL=http://api:8000
# API calls are proxied at request time by app/api/[...path]/route.ts using BACKEND_URL.
# `next start` listens on $PORT when the host sets one (default 3000) and on 0.0.0.0.
EXPOSE 3000
CMD ["bun", "run", "start"]
