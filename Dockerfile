# ─── Stage 1: Build ─────────────────────────────────
FROM node:20-alpine AS builder

# Install build tools for native modules (bcrypt, argon2, sharp, etc.)
RUN apk add --no-cache python3 make g++

WORKDIR /app

COPY package*.json ./
RUN npm ci --legacy-peer-deps

COPY . .
RUN npm run build

# Prune dev dependencies IN the builder (where build tools exist)
RUN npm prune --omit=dev --legacy-peer-deps

# ─── Stage 2: Production ────────────────────────────
FROM node:20-alpine AS production

WORKDIR /app

# Security: run as non-root user
RUN addgroup -g 1001 -S nestjs && \
    adduser -S nestjs -u 1001

# Copy already-compiled node_modules from builder (native binaries intact)
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./

# Copy built application
COPY --from=builder /app/dist ./dist

# Copy helper scripts
COPY --from=builder /app/scripts ./scripts

# Create necessary directories and fix permissions
RUN mkdir -p data uploads && chown -R nestjs:nestjs /app

USER nestjs

ENV NODE_ENV=production
ENV LOG_LEVEL=info
ENV PORT=3000

EXPOSE 3000

# Start application — run DB connectivity diagnostic first, then NestJS
CMD ["sh", "-c", "node scripts/db-startup-diag.js && node dist/src/main.js"]
