# ModelFoundry

A semantic search system with TypeScript API, Python embedder, Postgres+pgvector, and observability stack.

## Features

- **Vector Similarity Search**: Find semantically similar documents using cosine similarity
- **Hybrid Search**: Combine vector search with keyword matching (BM25-style)
- **Metadata Filtering**: Filter results by category, tags, and date ranges
- **Auto-scaling Inference**: Optional KServe deployment for production ML serving
- **Full Observability**: Prometheus metrics and Grafana dashboards

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Client    │────▶│  API (TS)   │────▶│  Embedder   │
│  CLI/HTTP   │     │  Express    │     │  (Python)   │
└─────────────┘     └──────┬──────┘     └──────┬──────┘
                           │                    │
                           ▼                    │
                    ┌─────────────┐             │
                    │  Postgres   │◀────────────┘
                    │  + pgvector │
                    └─────────────┘
```

## Quick Start

### Prerequisites

- Docker and Docker Compose
- Node.js 18+ (for CLI)
- Python 3.11+ (for evaluation scripts)

### 1. Start all services

```bash
make up
```

This starts:
- PostgreSQL with pgvector extension
- Python embedding service (sentence-transformers)
- TypeScript API server
- Prometheus (metrics)
- Grafana (dashboards)

### 2. Ingest the corpus

```bash
make ingest
```

### 3. Search

```bash
# Using make
make search q="what is machine learning"

# Using CLI
cd cli && npm install
npx ts-node search.ts "what is machine learning" --topK=5

# Using curl
curl -X POST http://localhost:3000/search \
  -H "Content-Type: application/json" \
  -d '{"query": "what is machine learning", "topK": 5}'
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | /search | Vector similarity search |
| GET | /doc/:id | Get document by ID |
| GET | /doc | List documents (paginated) |
| POST | /doc | Create document |
| POST | /ingest | Trigger corpus ingestion |
| GET | /health | Health check |
| GET | /metrics | Prometheus metrics |

### Search Request

```json
{
  "query": "machine learning algorithms",
  "topK": 5,
  "threshold": 0.5,
  "filters": {
    "category": "computer_science",
    "tags": ["AI", "ML"]
  },
  "hybridWeight": 0.2
}
```

### Search Response

```json
{
  "query": "machine learning algorithms",
  "results": [
    {
      "id": "uuid",
      "title": "Machine Learning",
      "body": "...",
      "metadata": {"category": "computer_science", "tags": ["AI", "ML"]},
      "score": 0.89,
      "snippet": "Machine learning is a subset of..."
    }
  ],
  "total": 5
}
```

## Evaluation

Run the evaluation script to compute Recall@K and MRR@K metrics:

```bash
make eval
```

Results are saved to `docs/eval_results.json`.

## Observability

### Prometheus Metrics

- `http_requests_total` - Request count by endpoint/method/status
- `http_request_duration_seconds` - Request latency histogram
- `db_query_duration_seconds` - Database query latency

Access Prometheus: http://localhost:9090

### Grafana Dashboards

Access Grafana: http://localhost:3001 (admin/admin)

Pre-configured dashboard includes:
- Request rate
- Latency percentiles (p50, p95)
- Database query latency
- Error rate

## KServe Deployment (Optional)

For production ML serving with auto-scaling:

```bash
# Create kind cluster and install KServe
make kserve-up

# Build and deploy embedding model
cd infra/kserve/embedding-server
docker build -t modelfoundry/embedding-server:latest .
kind load docker-image modelfoundry/embedding-server:latest --name modelfoundry
cd ../../..

make kserve-deploy

# Test the endpoint
make kserve-test
```

See [infra/kserve/README.md](infra/kserve/README.md) for details.

## Project Structure

```
ModelFoundry/
├── api/                    # TypeScript Node.js API
├── embedder/               # Python embedding service
├── db/                     # Database migrations
├── cli/                    # CLI search interface
├── eval/                   # Evaluation scripts
├── infra/kserve/           # KServe configuration
├── prometheus/             # Prometheus config
├── grafana/                # Grafana dashboards
├── docs/                   # Documentation
├── docker-compose.yml
├── Makefile
└── README.md
```

## Configuration

### Environment Variables

**API Service:**
- `PORT` - API port (default: 3000)
- `POSTGRES_HOST` - Database host
- `POSTGRES_PORT` - Database port
- `POSTGRES_DB` - Database name
- `POSTGRES_USER` - Database user
- `POSTGRES_PASSWORD` - Database password
- `EMBEDDER_URL` - Embedder service URL

**Embedder Service:**
- `POSTGRES_*` - Same as above

## Makefile Commands

```bash
make up          # Start all services
make down        # Stop all services
make build       # Build Docker images
make logs        # Tail service logs
make ingest      # Run corpus ingestion
make search q=?  # Test search
make eval        # Run evaluation
make clean       # Remove containers and volumes
make health      # Check service health
make db-shell    # PostgreSQL shell
```

## Development

### Running API locally

```bash
cd api
npm install
npm run dev
```

### Running Embedder locally

```bash
cd embedder
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Model Details

- **Embedding Model**: `all-MiniLM-L6-v2`
- **Dimensions**: 384
- **Index Type**: HNSW (cosine similarity)
- **Corpus**: 100 Wikipedia/arXiv snippets across diverse topics

## License

MIT
