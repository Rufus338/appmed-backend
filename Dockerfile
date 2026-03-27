FROM node:20-alpine
WORKDIR /usr/src/app

# Install build dependencies
RUN apk add --no-cache git python3 make g++

COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

EXPOSE 3000
ENV NODE_ENV=production
CMD ["node", "dist/main.js"]
