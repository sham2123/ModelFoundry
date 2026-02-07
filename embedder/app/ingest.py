"""
Corpus ingestion logic for loading documents and generating embeddings.
"""
import json
import os
import psycopg2
from psycopg2.extras import execute_values
from typing import List, Dict, Any
import logging

from .embedder import get_embedder

logger = logging.getLogger(__name__)


def get_db_connection():
    """Create a database connection using environment variables."""
    return psycopg2.connect(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=os.getenv("POSTGRES_PORT", "5432"),
        database=os.getenv("POSTGRES_DB", "modelfoundry"),
        user=os.getenv("POSTGRES_USER", "postgres"),
        password=os.getenv("POSTGRES_PASSWORD", "postgres")
    )


def load_corpus(corpus_path: str) -> List[Dict[str, Any]]:
    """
    Load corpus from JSON file.

    Args:
        corpus_path: Path to the corpus JSON file.

    Returns:
        List of document dictionaries with title, body, and metadata.
    """
    with open(corpus_path, "r") as f:
        corpus = json.load(f)
    logger.info(f"Loaded {len(corpus)} documents from {corpus_path}")
    return corpus


def ingest_documents(
    documents: List[Dict[str, Any]],
    batch_size: int = 32,
    clear_existing: bool = False
) -> Dict[str, Any]:
    """
    Ingest documents into the database with embeddings.

    Args:
        documents: List of document dicts with title, body, metadata fields.
        batch_size: Number of documents to embed at once.
        clear_existing: Whether to clear existing documents first.

    Returns:
        Dictionary with ingestion statistics.
    """
    embedder = get_embedder()
    conn = get_db_connection()
    cursor = conn.cursor()

    stats = {
        "documents_inserted": 0,
        "embeddings_generated": 0,
        "errors": []
    }

    try:
        if clear_existing:
            logger.info("Clearing existing documents and embeddings...")
            cursor.execute("DELETE FROM document_embeddings")
            cursor.execute("DELETE FROM documents")
            conn.commit()

        # Insert documents in batches
        for i in range(0, len(documents), batch_size):
            batch = documents[i:i + batch_size]
            logger.info(f"Processing batch {i // batch_size + 1} ({len(batch)} documents)")

            # Prepare document data
            doc_values = []
            for doc in batch:
                doc_values.append((
                    doc.get("title", "Untitled"),
                    doc.get("body", ""),
                    json.dumps(doc.get("metadata", {}))
                ))

            # Insert documents and get IDs using execute_values with RETURNING
            insert_query = """
                INSERT INTO documents (title, body, metadata)
                VALUES %s
                RETURNING id
            """

            cursor.execute("BEGIN")
            result = execute_values(
                cursor,
                insert_query,
                doc_values,
                template="(%s, %s, %s)",
                fetch=True
            )
            doc_ids = [row[0] for row in result]

            stats["documents_inserted"] += len(batch)

            # Generate embeddings for batch
            texts = [doc.get("body", "") for doc in batch]
            embeddings = embedder.embed(texts)

            # Insert embeddings
            embedding_values = [
                (str(doc_id), embedding.tolist(), embedder.model_name)
                for doc_id, embedding in zip(doc_ids, embeddings)
            ]

            execute_values(
                cursor,
                """
                INSERT INTO document_embeddings (doc_id, embedding, model_name)
                VALUES %s
                """,
                embedding_values,
                template="(%s, %s::vector, %s)"
            )

            stats["embeddings_generated"] += len(embeddings)
            conn.commit()

        logger.info(f"Ingestion complete: {stats}")
        return stats

    except Exception as e:
        conn.rollback()
        logger.error(f"Ingestion error: {e}")
        stats["errors"].append(str(e))
        raise

    finally:
        cursor.close()
        conn.close()


def ingest_from_file(
    corpus_path: str = "/app/data/corpus.json",
    clear_existing: bool = False
) -> Dict[str, Any]:
    """
    Load corpus from file and ingest into database.

    Args:
        corpus_path: Path to corpus JSON file.
        clear_existing: Whether to clear existing data.

    Returns:
        Ingestion statistics.
    """
    documents = load_corpus(corpus_path)
    return ingest_documents(documents, clear_existing=clear_existing)
