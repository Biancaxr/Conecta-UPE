FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/database/package.json packages/database/package.json
RUN npm ci --omit=dev --workspace @crm/api --workspace @crm/worker --workspace @crm/database

COPY apps/api apps/api
COPY apps/worker apps/worker
COPY packages/database packages/database

USER node
CMD ["node","apps/api/src/server.js"]
