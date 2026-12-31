# --- Stage 1: Build the Angular App ---
FROM --platform=$BUILDPLATFORM node:24-alpine AS build

WORKDIR /app

# Copy package files first to leverage Docker layer caching
COPY package.json package-lock.json ./
# Match package.json "packageManager" so npm ci accepts the lockfile.
RUN npm install -g npm@10.9.7
RUN npm ci

# Copy the rest of the source code
COPY . .

# Build configuration: `production` (full stack) or `frontend-only`.
ARG BUILD_CONFIGURATION=production

# Build the production bundle
RUN npm run build -- --configuration ${BUILD_CONFIGURATION}

# --- Stage 2: Serve with Nginx ---
# Pinned stable multi-arch index digest for reproducible builds.
FROM nginx:1.30.9-alpine@sha256:83cc137be6094da4a311e2882a048eb15d463ff06250f4c05dd611d27468bdce

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy our custom nginx config as a template; the nginx entrypoint substitutes
# BACKEND_PORT at container startup (default preserved by ENV below).
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY docker-entrypoint.d/25-logging.sh /docker-entrypoint.d/25-logging.sh
RUN chmod 0755 /docker-entrypoint.d/25-logging.sh
ENV BACKEND_PORT=8080

# Copy the built Angular app from the build stage
COPY --from=build /app/dist/my_mood/browser /usr/share/nginx/html

# Expose port 80
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]