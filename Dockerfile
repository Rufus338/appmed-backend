# ─── Stage 1: Build (Cache Bust: 2026-04-01-19h) ─────
# Sync with version 0.1.0 (DRAGONS)
FROM node:20-alpine AS builder

# Install build tools for native modules (bcrypt, argon2, etc.)
RUN apk add --no-cache python3 make g++

WORKDIR /app

COPY package*.json ./
# Remove --ignore-scripts to allow native module compilation
RUN npm ci --legacy-peer-deps

COPY . .
RUN npm run build

# ─── Stage 2: Production ─────────────────────────
FROM node:20-alpine AS production

WORKDIR /app

# Security: run as non-root user
RUN addgroup -g 1001 -S nestjs && \
    adduser -S nestjs -u 1001

COPY package*.json ./
# Install only production dependencies
# Remove --ignore-scripts here too
RUN npm ci --omit=dev --legacy-peer-deps && npm cache clean --force

COPY --from=builder /app/dist ./dist
# Copy helper scripts (test utilities) from builder so one-off commands can run them in production image
COPY --from=builder /app/scripts ./scripts

# Create necessary directories
RUN mkdir -p data uploads && chown -R nestjs:nestjs /app

USER nestjs

ENV NODE_ENV=production

# The main file is in dist/src/main.js based on the directory structure
# Diagnostic & Start
CMD ["sh", "-c", "echo '🔍 [DIAGNOSTIC] File check:' && ls -R dist/src && echo '🚀 [BOOTING] v0.1.5-SHERLOCK' && node dist/src/main.js"]
