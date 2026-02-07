.PHONY: up down logs ingest search eval build clean help kserve-up kserve-deploy kserve-test

# Default target
help:
	@echo "ModelFoundry - Semantic Search System"
	@echo ""
	@echo "Available targets:"
	@echo "  make up          - Start all services"
	@echo "  make down        - Stop all services"
	@echo "  make build       - Build all Docker images"
	@echo "  make logs        - Tail service logs"
	@echo "  make ingest      - Run corpus ingestion"
	@echo "  make search q=?  - Test search (e.g., make search q='machine learning')"
	@echo "  make eval        - Run evaluation script"
	@echo "  make clean       - Remove all containers and volumes"
	@echo ""
	@echo "KServe targets:"
	@echo "  make kserve-up   - Create kind cluster and install KServe"
	@echo "  make kserve-deploy - Deploy embedding model to KServe"
	@echo "  make kserve-test - Test KServe inference endpoint"

# Start all services
up:
	docker-compose up -d
	@echo "Waiting for services to be healthy..."
	@sleep 5
	@docker-compose ps

# Stop all services
down:
	docker-compose down

# Build all Docker images
build:
	docker-compose build

# Tail service logs
logs:
	docker-compose logs -f

# Run corpus ingestion
ingest:
	@echo "Triggering corpus ingestion..."
	curl -X POST http://localhost:3000/ingest \
		-H "Content-Type: application/json" \
		-d '{"clearExisting": true}'

# Test search
search:
ifndef q
	@echo "Usage: make search q='your query'"
	@echo "Example: make search q='machine learning'"
else
	@curl -s -X POST http://localhost:3000/search \
		-H "Content-Type: application/json" \
		-d '{"query": "$(q)", "topK": 5}' | python3 -m json.tool
endif

# Run evaluation script
eval:
	@echo "Running evaluation..."
	docker-compose exec -T embedder python -c "import sys; sys.path.insert(0, '/app'); exec(open('/app/../eval/evaluate.py').read())" || \
		python3 eval/evaluate.py

# Clean up everything
clean:
	docker-compose down -v
	docker system prune -f

# Health check
health:
	@curl -s http://localhost:3000/health | python3 -m json.tool

# View metrics
metrics:
	@curl -s http://localhost:3000/metrics

# Database shell
db-shell:
	docker-compose exec db psql -U postgres -d modelfoundry

# API shell
api-shell:
	docker-compose exec api sh

# Embedder shell
embedder-shell:
	docker-compose exec embedder sh

# KServe: Create kind cluster and install KServe
kserve-up:
	@echo "Creating kind cluster..."
	kind create cluster --name modelfoundry --config infra/kserve/kind-config.yaml || true
	@echo "Installing KServe..."
	./infra/kserve/setup.sh

# KServe: Deploy embedding model
kserve-deploy:
	kubectl apply -f infra/kserve/inference-service.yaml
	@echo "Waiting for InferenceService to be ready..."
	kubectl wait --for=condition=Ready inferenceservice/embedding-service --timeout=300s

# KServe: Test inference endpoint
kserve-test:
	@echo "Testing KServe inference endpoint..."
	./infra/kserve/test-endpoint.sh
