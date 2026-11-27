FROM node:22
WORKDIR /app

COPY api/package.json api/package-lock.json ./
COPY api/prisma/schema.prisma prisma/schema.prisma
RUN npm ci --no-audit --no-fund && touch .env

COPY api/prisma ./prisma
COPY api/src ./src
COPY api/tsconfig.json ./
