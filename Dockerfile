# ─── Stage 1: Build ───────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci --ignore-scripts --legacy-peer-deps

COPY . .
RUN npm run build

# ─── Stage 2: Production ─────────────────────────
FROM node:20-alpine AS production

WORKDIR /app

# Security: run as non-root user
RUN addgroup -g 1001 -S nestjs && \
    adduser -S nestjs -u 1001

COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --legacy-peer-deps && npm cache clean --force

COPY --from=builder /app/dist ./dist

# Create data directory for SQLite cache
RUN mkdir -p data && chown -R nestjs:nestjs /app

USER nestjs

ENV NODE_ENV=production

CMD ["node", "dist/src/main.js"]
