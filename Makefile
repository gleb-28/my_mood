.PHONY: deploy up down up-frontend down-frontend

# Deploy to the VPS configured in deploy/deploy.env.
deploy:
	./deploy/deploy.sh

# Run the full stack locally using published GHCR images.
up:
	docker compose pull
	docker compose up -d

down:
	docker compose down

# Run only the frontend locally using the published GHCR image.
up-frontend:
	docker compose -f docker-compose.frontend-only.yaml pull
	docker compose -f docker-compose.frontend-only.yaml up -d

down-frontend:
	docker compose -f docker-compose.frontend-only.yaml down
