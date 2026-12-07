# Multi-stage Docker build for Kepler (AI Engineering Command Center)
FROM node:24-bookworm-slim AS base

RUN apt-get update && apt-get install -y --no-install-recommends \
  git \
  python3 \
  make \
  g++ \
  ca-certificates \
  curl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy manifests first for layer caching
COPY package.json pnpm-lock.yaml* package-lock.json* ./

RUN npm install --no-audit --no-fund --ignore-scripts \
  && npm rebuild node-pty

COPY . .

RUN npm run build

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV KEPLER_DB_PATH=/app/data/kepler.sqlite
ENV KEPLER_VAULT_KEY_PATH=/app/data/vault.key

RUN mkdir -p /app/data

VOLUME ["/app/data"]
EXPOSE 3000

CMD ["npm", "run", "start"]
