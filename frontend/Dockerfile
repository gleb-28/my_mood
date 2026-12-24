# --- Stage 1: Build the Angular App ---
FROM node:20-alpine AS build

WORKDIR /app

# Copy package files first to leverage Docker layer caching
COPY package.json package-lock.json ./
RUN npm ci

# Copy the rest of the source code
COPY . .

# Build configuration: `production` (full stack) or `frontend-only`.
ARG BUILD_CONFIGURATION=production

# Build the production bundle
RUN npm run build -- --configuration ${BUILD_CONFIGURATION}

# --- Stage 2: Serve with Nginx ---
FROM nginx:alpine

# Remove default nginx config
RUN rm /etc/nginx/conf.d/default.conf

# Copy our custom nginx config as a template; the nginx entrypoint substitutes
# BACKEND_PORT at container startup (default preserved by ENV below).
COPY nginx.conf /etc/nginx/templates/default.conf.template
ENV BACKEND_PORT=8080

# Copy the built Angular app from the build stage
COPY --from=build /app/dist/my_mood/browser /usr/share/nginx/html

# Expose port 80
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]