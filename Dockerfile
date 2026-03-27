FROM node:20-alpine AS builder
WORKDIR /usr/src/app

# Install build dependencies
RUN apk add --no-cache git python3 make g++

COPY package*.json ./
# Install all deps (including dev) for build
RUN npm ci

COPY . .
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /usr/src/app

# Copy production package files and install only production deps
COPY package*.json ./
RUN npm ci --only=production

# Copy built output from builder
COPY --from=builder /usr/src/app/dist ./dist
# copy uploads directory if present
COPY --from=builder /usr/src/app/uploads ./uploads

EXPOSE 3000
ENV NODE_ENV=production
CMD ["node", "dist/main.js"]
