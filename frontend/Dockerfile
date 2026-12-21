# OrthoScope Research web interface (Next.js 15)
FROM oven/bun:1 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
ARG BACKEND_URL=http://api:8000
ENV BACKEND_URL=${BACKEND_URL}
RUN bun run build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["bun", "run", "start"]
