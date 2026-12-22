# Production image for the AMPSCZ forms viewer (Next.js standalone output).
# Build:  docker build -t ampscz-db-webui .
# Run:    docker run -p 127.0.0.1:3000:3000 --env-file <file> ampscz-db-webui
# The file holds the settings from .env.example, without quotes: DATABASE_URL and either the sign-in settings or
# AUTH_DISABLED=true. They are only needed at runtime; the build touches neither the database nor the provider.
# Server setup: deploy/README.md

FROM node:24-alpine AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
RUN pnpm build

FROM node:24-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
USER app
EXPOSE 3000
CMD ["node", "server.js"]
