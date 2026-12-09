FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/database/package.json packages/database/package.json
RUN npm ci --workspace @crm/web --include-workspace-root=false
COPY presentation presentation
ARG VITE_CRM_URL=""
ENV VITE_CRM_URL=$VITE_CRM_URL
RUN npm run build:presentation
FROM nginx:1.27-alpine
COPY docker/presentation.nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/presentation/dist /usr/share/nginx/html
