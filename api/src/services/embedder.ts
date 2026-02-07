import axios from 'axios';

const EMBEDDER_URL = process.env.EMBEDDER_URL || 'http://localhost:8000';

interface EmbedResponse {
  embeddings: number[][];
  model: string;
  dimension: number;
}

/**
 * Get embeddings for texts from the Python embedder service
 */
export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  try {
    const response = await axios.post<EmbedResponse>(`${EMBEDDER_URL}/embed`, {
      texts,
    });
    return response.data.embeddings;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`Embedder service error: ${error.message}`);
    }
    throw error;
  }
}

/**
 * Get embedding for a single text
 */
export async function getEmbedding(text: string): Promise<number[]> {
  const embeddings = await getEmbeddings([text]);
  return embeddings[0];
}

/**
 * Check embedder service health
 */
export async function checkEmbedderHealth(): Promise<boolean> {
  try {
    const response = await axios.get(`${EMBEDDER_URL}/health`);
    return response.data.status === 'healthy';
  } catch (error) {
    console.error('Embedder health check failed:', error);
    return false;
  }
}

/**
 * Trigger corpus ingestion on the embedder service
 */
export async function triggerIngestion(
  corpusPath?: string,
  clearExisting: boolean = false
): Promise<{ documents_inserted: number; embeddings_generated: number }> {
  try {
    const response = await axios.post(`${EMBEDDER_URL}/ingest`, {
      corpus_path: corpusPath || '/app/data/corpus.json',
      clear_existing: clearExisting,
    });
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`Ingestion failed: ${error.response?.data?.detail || error.message}`);
    }
    throw error;
  }
}
