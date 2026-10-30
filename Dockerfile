# Stage 1: Build static assets
FROM node:20-alpine AS build

WORKDIR /app

# Enable pnpm via corepack
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy dependency manifests
COPY package.json pnpm-lock.yaml ./

# Install dependencies deterministically
RUN pnpm install --frozen-lockfile

# Copy source code and build production bundle
COPY . .
RUN pnpm run build

# Stage 2: Serve with Nginx
FROM nginx:alpine

# Clean default html
RUN rm -rf /usr/share/nginx/html/*

# Copy built assets
COPY --from=build /app/dist /usr/share/nginx/html

# Copy Nginx template for automated envsubst at container startup
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

# Default runtime environment variables (overridden dynamically at runtime by start_app.sh via SSM)
ENV PORT=80
ENV CLIENT_MAX_BODY_SIZE=256M
ENV BACKEND_API_URL=http://hpms-backend:8080

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
