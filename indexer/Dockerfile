# Build stage: full dependencies, Prisma client generation and TypeScript compile.
FROM node:20-alpine AS builder
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Runtime dependencies only. The prisma CLI stays because the container runs
# `prisma migrate deploy` on start.
FROM node:20-alpine AS prod-deps
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm install --no-save --no-audit --no-fund prisma@"$(node -p "require('./package.json').devDependencies.prisma")"
COPY prisma ./prisma
RUN npx prisma generate

# Final image: compiled output, production node_modules and migrations only.
FROM node:20-alpine AS runner
RUN apk add --no-cache openssl
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S -g 1001 app && adduser -S -u 1001 -G app app
COPY --from=prod-deps --chown=app:app /app/node_modules ./node_modules
COPY --from=builder --chown=app:app /app/dist ./dist
COPY --chown=app:app package.json ./
COPY --chown=app:app prisma ./prisma
USER app
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/index.js"]
