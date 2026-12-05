FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG VITE_SIGNALING=
ENV VITE_SIGNALING=$VITE_SIGNALING
RUN npm run build

FROM nginx:1.27-alpine AS web
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80

FROM node:20-alpine AS signaling
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
ENV PORT=4444
EXPOSE 4444
USER node
CMD ["node", "node_modules/y-webrtc/bin/server.js"]
