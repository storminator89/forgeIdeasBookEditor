FROM node:24-slim AS deps
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY patches/ patches/
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY packages/env/package.json packages/env/
COPY packages/config/package.json packages/config/
# Optional private certificate chain for build networks with a TLS proxy.
RUN --mount=type=secret,id=build-ca \
    if [ -f /run/secrets/build-ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build-ca; fi && \
    npm install -g "$(node -p "require('./package.json').packageManager")" && pnpm install --frozen-lockfile

FROM deps AS builder
COPY . .
ENV DATABASE_URL=file:/app/data/dev.db NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN --mount=type=secret,id=build-ca \
    if [ -f /run/secrets/build-ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build-ca; fi && \
    pnpm db:generate && pnpm db:push && pnpm --filter web build

FROM node:24-slim AS runner
RUN apt-get update && apt-get install -y --no-install-recommends tini && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /app/apps/web/public/atelier ./apps/web/public/atelier
COPY --from=builder --chown=1001:1001 /app/data/dev.db ./empty.db
COPY --chmod=755 docker/entrypoint.sh ./entrypoint.sh

# Keep the original volume locations and UID for existing installations.
RUN chmod 644 /app/apps/web/public/atelier/*.webp /app/apps/web/public/atelier/*.mp3 /app/apps/web/public/atelier/SourceSerif4-* && \
    mkdir -p /app/data /app/public/uploads && chown -R 1001:1001 /app/data /app/public/uploads
USER 1001:1001
EXPOSE 3000
ENV DATABASE_URL=file:/app/data/dev.db UPLOAD_DIR=/app/public/uploads NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
ENTRYPOINT ["tini", "--", "./entrypoint.sh"]
CMD ["node", "apps/web/server.js"]
