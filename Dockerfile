FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json .npmrc ./
RUN npm ci
COPY . .
ARG VITE_AMAP_SEARCH=false
ARG VITE_AMAP_JS_KEY=
ARG VITE_AMAP_STORAGE=disabled
ARG VITE_AMAP_EXPORT=disabled
RUN npm run build

FROM nginx:alpine AS web
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

FROM node:22-bookworm-slim AS gateway
WORKDIR /app
COPY package*.json .npmrc ./
RUN npm ci --omit=dev
COPY gateway ./gateway
USER node
CMD ["node","gateway/server.mjs"]
