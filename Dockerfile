# Production multi-stage Dockerfile for Google Cloud Run
# Stage 1: Build the Vite + React TypeScript SPA
FROM node:20-alpine AS build

WORKDIR /app

# Install dependencies using package-lock for reproducible builds
COPY package.json package-lock.json ./
RUN npm ci

# Copy application source code and compile production bundle
COPY . .
RUN npm run build

# Stage 2: Minimal runtime image serving static assets via Nginx
FROM nginx:1.27-alpine

ENV PORT=8080

# Template is processed by Nginx entrypoint envsubst on startup
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
