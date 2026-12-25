FROM node:20-alpine AS builder

WORKDIR /workspace

COPY package*.json ./
COPY apps/web/package*.json apps/web/

RUN npm install --ignore-scripts

COPY . .

WORKDIR /workspace/apps/web

RUN npx prisma generate
RUN npm run build

FROM node:20-alpine AS runner

WORKDIR /workspace

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup -S nodejs && adduser -S nextjs -G nodejs

COPY --from=builder /workspace/apps/web/.next/standalone ./
COPY --from=builder /workspace/apps/web/.next/static ./apps/web/.next/static

USER nextjs

EXPOSE 3000

CMD ["node","apps/web/server.js"]
