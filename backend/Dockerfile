FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci
COPY backend backend
RUN npm run db:generate && npm run build -w backend
RUN test -f /app/backend/dist/main.js
WORKDIR /app/backend
USER node
EXPOSE 8093
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
