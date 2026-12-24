.PHONY: deploy up down up-frontend down-frontend

# Deploy to the VPS configured in deploy/deploy.env.
deploy:
	./deploy/deploy.sh

# Run the full stack locally.
up:
	docker compose up -d --build

down:
	docker compose down

# Run only the frontend locally.
up-frontend:
	docker compose -f docker-compose.frontend.yaml up -d --build

down-frontend:
	docker compose -f docker-compose.frontend.yaml down
