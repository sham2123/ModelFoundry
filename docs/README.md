# ModelFoundry Documentation

## Overview

ModelFoundry is a semantic search system that uses vector embeddings to find semantically similar documents. It consists of:

1. **TypeScript API** - Express.js server handling search requests
2. **Python Embedder** - FastAPI service generating embeddings with sentence-transformers
3. **PostgreSQL + pgvector** - Vector database for similarity search
4. **Observability Stack** - Prometheus + Grafana for metrics

## Architecture Deep Dive

### Embedding Pipeline

1. User submits a search query to the API
2. API forwards the query to the Python embedder service
3. Embedder uses `all-MiniLM-L6-v2` to generate a 384-dimensional vector
4. API queries PostgreSQL using pgvector's cosine similarity operator
5. Results are ranked by similarity score and returned

### Vector Index

The system uses HNSW (Hierarchical Navigable Small World) index for approximate nearest neighbor search:

```sql
CREATE INDEX idx_embeddings_hnsw ON document_embeddings
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);
```

Parameters:
- `m = 16`: Maximum connections per layer
- `ef_construction = 64`: Size of dynamic candidate list during build

### Hybrid Search

When `hybridWeight > 0`, the search combines:
- Vector similarity (semantic matching)
- Keyword matching (using PostgreSQL's `ts_vector`)

Score formula: `final_score = vector_score * (1 - weight) + keyword_score * weight`

## API Reference

### POST /search

Search for semantically similar documents.

**Request:**
```json
{
  "query": "string",
  "topK": 5,
  "threshold": 0.0,
  "filters": {
    "category": "string",
    "tags": ["string"],
    "dateFrom": "ISO date",
    "dateTo": "ISO date"
  },
  "hybridWeight": 0.0
}
```

**Response:**
```json
{
  "query": "string",
  "results": [
    {
      "id": "uuid",
      "title": "string",
      "body": "string",
      "metadata": {},
      "score": 0.0,
      "snippet": "string"
    }
  ],
  "total": 0
}
```

### GET /doc/:id

Get a document by ID.

### GET /doc

List documents with pagination.

**Query params:**
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 20, max: 100)

### POST /ingest

Trigger corpus ingestion.

**Request:**
```json
{
  "corpusPath": "/app/data/corpus.json",
  "clearExisting": true
}
```

### GET /health

Health check endpoint.

**Response:**
```json
{
  "status": "healthy",
  "services": {
    "database": "up",
    "embedder": "up"
  }
}
```

### GET /metrics

Prometheus metrics endpoint.

## Evaluation Metrics

### Recall@K

Measures the proportion of relevant documents found in the top K results.

Formula: `Recall@K = (# relevant docs in top K) / (# total relevant docs)`

Since we have one relevant doc per query, this is binary (0 or 1).

### MRR@K (Mean Reciprocal Rank)

Measures the rank position of the first relevant document.

Formula: `MRR@K = (1/N) * Σ(1/rank_i)` for all queries where rank <= K

## Performance Tuning

### PostgreSQL

```sql
-- Increase work_mem for sorting
SET work_mem = '256MB';

-- Adjust HNSW search parameter
SET hnsw.ef_search = 100;  -- Higher = better recall, slower
```

### Embedder

- Batch embedding requests when possible
- Use GPU for higher throughput
- Consider quantization for faster inference

### API

- Connection pooling (max 20 connections)
- Request caching for repeated queries
- Load balancing for horizontal scaling

## Troubleshooting

### Slow searches

1. Check HNSW index exists: `\d document_embeddings`
2. Verify `ef_search` parameter
3. Check database connection pool

### Low recall

1. Verify embeddings are normalized
2. Check if threshold is too high
3. Try hybrid search for keyword-heavy queries

### Embedder timeout

1. Check model is loaded (startup takes ~30s)
2. Reduce batch size
3. Add more replicas (KServe)

## Corpus Format

Documents should be JSON with this structure:

```json
{
  "title": "Document Title",
  "body": "Main content for embedding...",
  "metadata": {
    "category": "category_name",
    "tags": ["tag1", "tag2"],
    "source": "wikipedia"
  }
}
```
