# ─── Dockerfile optimisé pour Cloud Run ────────────
# Objectif : build < 5 min (vs 25+ min)
# Optimisations :
#   - npm audit/fund désactivés (économie ~30-60s)
#   - Contexte de build allégé via .dockerignore
#   - Dépendances frontend supprimées du backend
#   - Pas de source maps en production (fichiers .map inutiles)

# ─── Stage 1: Build ─────────────────────────────────
FROM node:20-alpine AS builder

# Accélération npm: désactiver audit et fund (économie ~30-60s par npm ci)
RUN npm config set audit false && npm config set fund false

# Puppeteer: ne PAS télécharger Chrome pendant le build. Le binaire glibc
# téléchargé par Puppeteer ne fonctionne pas sur Alpine (musl) ; on utilisera
# le paquet `chromium` Alpine installé dans le stage production.
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true

# Install build tools for native modules (bcrypt, argon2, sharp, etc.)
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Copier d'abord package.json uniquement pour profiter du cache Docker layer
COPY package*.json ./

# Installer TOUTES les dépendances (dev incluses pour le build)
# --ignore-scripts évite la compilation des natifs ici (on rebuild après)
RUN npm ci --legacy-peer-deps

# Maintenant copier le code source
COPY . .

# Supprimer le placeholder React App.tsx qui n'a rien à faire dans le backend
RUN rm -f src/App.tsx

# Build avec tsconfig.build.json (skip tests/specs)
RUN npm run build

# Supprimer les fichiers .map produits par le build (inutiles en prod)
RUN find dist -name '*.map' -delete

# Prune dev dependencies IN the builder (où les outils de build existent)
RUN npm prune --omit=dev --legacy-peer-deps

# ─── Stage 2: Production ────────────────────────────
FROM node:20-alpine AS production

# Pas besoin de python3/make/g++ ici — on copie les binaires natifs déjà compilés
RUN npm config set audit false && npm config set fund false

WORKDIR /app

# Security: run as non-root user
RUN addgroup -g 1001 -S nestjs && \
    adduser -S nestjs -u 1001

# ─── Chromium (Puppeteer) — binaire Alpine natif (musl) ────────────────
# Le binaire Chrome téléchargé par Puppeteer (googleapis) est compilé pour
# glibc et NE FONCTIONNE PAS sur Alpine. On installe donc le paquet `chromium`
# d'Alpine (compilé pour musl) + polices pour un rendu PDF correct.
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    harfbuzz \
    ca-certificates \
    fontconfig \
    ttf-freefont

# Indiquer à Puppeteer d'utiliser le Chromium système (et ne PAS tenter de
# télécharger son propre binaire au runtime : le cache est en lecture seule
# sur Cloud Run et le home de nestjs serait vide).
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
# Alpine récent fournit /usr/bin/chromium (les anciennes versions utilisaient
# /usr/bin/chromium-browser). Le code auto-détecte les deux, mais on indique
# ici le chemin standard actuel.
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# Copy already-compiled node_modules from builder (native binaries intact)
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./

# Copy built application (sans les .map)
COPY --from=builder /app/dist ./dist

# Copy helper scripts (uniquement db-startup-diag.js nécessaire)
COPY --from=builder /app/scripts/db-startup-diag.js ./scripts/db-startup-diag.js

# Create necessary directories and fix permissions
RUN mkdir -p data && chown -R nestjs:nestjs /app

USER nestjs

ENV NODE_ENV=production
ENV LOG_LEVEL=info

# PORT est injecté par Cloud Run (8080). Fallback 3000 dans main.ts pour le dev local.
# EXPOSE non spécifié pour éviter conflit avec le health check Cloud Run.

# Start application — run DB connectivity diagnostic first (non-blocking), then NestJS
# ⚠️ Utilisation de `;` au lieu de `&&` : si le diagnostic échoue (cold start Neon
#    > 15s, DNS lent), le conteneur ne doit PAS mourir avant le boot NestJS.
#    main.ts contient déjà sa propre préchauffe Neon non-bloquante + retry TypeORM.
CMD ["sh", "-c", "node scripts/db-startup-diag.js; node dist/src/main.js"]
