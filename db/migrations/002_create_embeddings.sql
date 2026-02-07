-- Migration: 002_create_embeddings
-- Description: Create embeddings table for vector storage

CREATE TABLE IF NOT EXISTS document_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    doc_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    embedding vector(384),  -- all-MiniLM-L6-v2 produces 384-dimensional vectors
    model_name TEXT NOT NULL DEFAULT 'all-MiniLM-L6-v2',
    created_at TIMESTAMPTZ DEFAULT NOW(),

    -- Ensure one embedding per document per model
    CONSTRAINT unique_doc_model UNIQUE (doc_id, model_name)
);

-- Index for fast document lookup
CREATE INDEX idx_embeddings_doc_id ON document_embeddings(doc_id);
