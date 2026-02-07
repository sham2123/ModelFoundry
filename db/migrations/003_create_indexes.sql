-- Migration: 003_create_indexes
-- Description: Create HNSW index for fast approximate nearest neighbor search

-- HNSW index for cosine similarity (recommended for semantic search)
-- m: max connections per layer (higher = better recall, more memory)
-- ef_construction: size of dynamic candidate list during index build
CREATE INDEX idx_embeddings_hnsw ON document_embeddings
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);

-- Alternative: IVFFlat index (faster build, lower memory, slightly lower recall)
-- Uncomment if HNSW performance is not needed
-- CREATE INDEX idx_embeddings_ivfflat ON document_embeddings
-- USING ivfflat (embedding vector_cosine_ops)
-- WITH (lists = 100);
