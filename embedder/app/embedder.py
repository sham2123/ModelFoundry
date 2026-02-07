"""
Embedding service using sentence-transformers.
"""
import numpy as np
from sentence_transformers import SentenceTransformer
from typing import List, Union
import logging

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Wrapper around sentence-transformers for generating embeddings."""

    def __init__(self, model_name: str = "all-MiniLM-L6-v2"):
        """
        Initialize the embedding model.

        Args:
            model_name: Name of the sentence-transformers model to use.
        """
        self.model_name = model_name
        logger.info(f"Loading embedding model: {model_name}")
        self.model = SentenceTransformer(model_name)
        self.embedding_dim = self.model.get_sentence_embedding_dimension()
        logger.info(f"Model loaded. Embedding dimension: {self.embedding_dim}")

    def embed(self, texts: Union[str, List[str]]) -> np.ndarray:
        """
        Generate embeddings for input text(s).

        Args:
            texts: Single string or list of strings to embed.

        Returns:
            numpy array of shape (n_texts, embedding_dim)
        """
        if isinstance(texts, str):
            texts = [texts]

        embeddings = self.model.encode(
            texts,
            convert_to_numpy=True,
            normalize_embeddings=True,  # Normalize for cosine similarity
            show_progress_bar=len(texts) > 10
        )

        return embeddings

    def embed_single(self, text: str) -> List[float]:
        """
        Generate embedding for a single text and return as list.

        Args:
            text: Text to embed.

        Returns:
            List of floats representing the embedding.
        """
        embedding = self.embed(text)
        return embedding[0].tolist()


# Global instance for reuse
_embedder: EmbeddingService = None


def get_embedder() -> EmbeddingService:
    """Get or create the global embedder instance."""
    global _embedder
    if _embedder is None:
        _embedder = EmbeddingService()
    return _embedder
