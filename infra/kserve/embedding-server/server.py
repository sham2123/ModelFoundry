"""
KServe-compatible embedding server for sentence-transformers models.
Implements the V2 inference protocol.
"""
import os
import logging
from typing import List, Dict, Any

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from sentence_transformers import SentenceTransformer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load model
MODEL_NAME = os.getenv("MODEL_NAME", "all-MiniLM-L6-v2")
logger.info(f"Loading model: {MODEL_NAME}")
model = SentenceTransformer(MODEL_NAME)
EMBEDDING_DIM = model.get_sentence_embedding_dimension()
logger.info(f"Model loaded. Embedding dimension: {EMBEDDING_DIM}")

app = FastAPI(
    title="Embedding Server",
    description="KServe-compatible embedding service"
)


# V2 Inference Protocol models
class InferenceRequest(BaseModel):
    """V2 inference request format."""
    inputs: List[Dict[str, Any]]


class InferenceResponse(BaseModel):
    """V2 inference response format."""
    model_name: str
    model_version: str
    outputs: List[Dict[str, Any]]


class HealthResponse(BaseModel):
    """Health check response."""
    status: str
    model: str
    dimension: int


@app.get("/health")
async def health() -> HealthResponse:
    """Health check endpoint."""
    return HealthResponse(
        status="healthy",
        model=MODEL_NAME,
        dimension=EMBEDDING_DIM
    )


@app.get("/v2/health/ready")
async def ready():
    """Readiness probe for KServe."""
    return {"status": "ready"}


@app.get("/v2/health/live")
async def live():
    """Liveness probe for KServe."""
    return {"status": "live"}


@app.get("/v2/models/{model_name}")
async def model_metadata(model_name: str):
    """Model metadata endpoint."""
    return {
        "name": model_name,
        "versions": ["1"],
        "platform": "sentence-transformers",
        "inputs": [
            {
                "name": "text",
                "datatype": "BYTES",
                "shape": [-1]
            }
        ],
        "outputs": [
            {
                "name": "embedding",
                "datatype": "FP32",
                "shape": [-1, EMBEDDING_DIM]
            }
        ]
    }


@app.post("/v2/models/{model_name}/infer")
async def infer(model_name: str, request: InferenceRequest) -> InferenceResponse:
    """
    V2 inference endpoint.

    Request format:
    {
        "inputs": [
            {"name": "text", "data": ["text1", "text2", ...]}
        ]
    }
    """
    try:
        # Extract texts from inputs
        texts = []
        for inp in request.inputs:
            if inp.get("name") == "text" and "data" in inp:
                texts.extend(inp["data"])

        if not texts:
            raise HTTPException(status_code=400, detail="No texts provided in inputs")

        # Generate embeddings
        embeddings = model.encode(
            texts,
            convert_to_numpy=True,
            normalize_embeddings=True
        )

        return InferenceResponse(
            model_name=model_name,
            model_version="1",
            outputs=[
                {
                    "name": "embedding",
                    "datatype": "FP32",
                    "shape": list(embeddings.shape),
                    "data": embeddings.tolist()
                }
            ]
        )

    except Exception as e:
        logger.error(f"Inference error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


# Simple endpoint for direct use
class EmbedRequest(BaseModel):
    texts: List[str]


class EmbedResponse(BaseModel):
    embeddings: List[List[float]]
    model: str
    dimension: int


@app.post("/embed", response_model=EmbedResponse)
async def embed(request: EmbedRequest):
    """Simple embedding endpoint (non-V2 format)."""
    if not request.texts:
        raise HTTPException(status_code=400, detail="No texts provided")

    embeddings = model.encode(
        request.texts,
        convert_to_numpy=True,
        normalize_embeddings=True
    )

    return EmbedResponse(
        embeddings=embeddings.tolist(),
        model=MODEL_NAME,
        dimension=EMBEDDING_DIM
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080)
