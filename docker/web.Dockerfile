# Estágio 1: build do novo frontend (apps/web).
FROM node:22-alpine AS web-build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/database/package.json packages/database/package.json
RUN npm ci --workspace @crm/web --include-workspace-root=false
COPY apps/web apps/web
ENV WEB_BASE=/
# O build lê dist/ apenas no servidor de desenvolvimento; não é necessário aqui.
RUN npm run build --workspace @crm/web

# Estágio 2: somente o frontend React na raiz.
FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
RUN rm -f /usr/share/nginx/html/index.html /usr/share/nginx/html/50x.html
COPY --from=web-build /app/apps/web/dist /usr/share/nginx/html
