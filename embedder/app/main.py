"""
FastAPI server for embedding generation and corpus ingestion.
"""
import logging
import os
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

from .embedder import get_embedder
from .ingest import ingest_from_file, ingest_documents

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="ModelFoundry Embedder",
    description="Embedding service using sentence-transformers",
    version="1.0.0"
)


# Request/Response models
class EmbedRequest(BaseModel):
    """Request model for embedding generation."""
    texts: List[str]


class EmbedResponse(BaseModel):
    """Response model for embedding generation."""
    embeddings: List[List[float]]
    model: str
    dimension: int


class IngestRequest(BaseModel):
    """Request model for corpus ingestion."""
    corpus_path: Optional[str] = "/app/data/corpus.json"
    clear_existing: bool = False


class IngestResponse(BaseModel):
    """Response model for ingestion results."""
    documents_inserted: int
    embeddings_generated: int
    errors: List[str]


class DocumentIngestRequest(BaseModel):
    """Request model for direct document ingestion."""
    documents: List[dict]
    clear_existing: bool = False


class HealthResponse(BaseModel):
    """Response model for health check."""
    status: str
    model_loaded: bool
    model_name: str
    embedding_dimension: int


@app.on_event("startup")
async def startup_event():
    """Pre-load the embedding model on startup."""
    logger.info("Starting up embedder service...")
    try:
        embedder = get_embedder()
        logger.info(f"Model loaded: {embedder.model_name}")
    except Exception as e:
        logger.error(f"Failed to load model: {e}")
        raise


@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint."""
    try:
        embedder = get_embedder()
        return HealthResponse(
            status="healthy",
            model_loaded=True,
            model_name=embedder.model_name,
            embedding_dimension=embedder.embedding_dim
        )
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Service unhealthy: {e}")


@app.post("/embed", response_model=EmbedResponse)
async def embed_texts(request: EmbedRequest):
    """
    Generate embeddings for input texts.

    Args:
        request: EmbedRequest with list of texts to embed.

    Returns:
        EmbedResponse with embeddings and model info.
    """
    if not request.texts:
        raise HTTPException(status_code=400, detail="No texts provided")

    if len(request.texts) > 1000:
        raise HTTPException(status_code=400, detail="Maximum 1000 texts per request")

    try:
        embedder = get_embedder()
        embeddings = embedder.embed(request.texts)

        return EmbedResponse(
            embeddings=embeddings.tolist(),
            model=embedder.model_name,
            dimension=embedder.embedding_dim
        )
    except Exception as e:
        logger.error(f"Embedding error: {e}")
        raise HTTPException(status_code=500, detail=f"Embedding failed: {e}")


@app.post("/ingest", response_model=IngestResponse)
async def ingest_corpus(request: IngestRequest):
    """
    Ingest corpus from file into the database.

    Args:
        request: IngestRequest with corpus path and options.

    Returns:
        IngestResponse with ingestion statistics.
    """
    try:
        stats = ingest_from_file(
            corpus_path=request.corpus_path,
            clear_existing=request.clear_existing
        )
        return IngestResponse(**stats)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail=f"Corpus file not found: {request.corpus_path}")
    except Exception as e:
        logger.error(f"Ingestion error: {e}")
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {e}")


@app.post("/ingest/documents", response_model=IngestResponse)
async def ingest_documents_endpoint(request: DocumentIngestRequest):
    """
    Ingest documents directly (without file).

    Args:
        request: DocumentIngestRequest with documents array.

    Returns:
        IngestResponse with ingestion statistics.
    """
    if not request.documents:
        raise HTTPException(status_code=400, detail="No documents provided")

    try:
        stats = ingest_documents(
            documents=request.documents,
            clear_existing=request.clear_existing
        )
        return IngestResponse(**stats)
    except Exception as e:
        logger.error(f"Ingestion error: {e}")
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {e}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
