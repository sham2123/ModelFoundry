import { Router, Request, Response } from 'express';
import { query } from '../services/database';
import { getEmbedding } from '../services/embedder';

const router = Router();

interface SearchRequest {
  query: string;
  topK?: number;
  threshold?: number;
  filters?: {
    category?: string;
    tags?: string[];
    dateFrom?: string;
    dateTo?: string;
  };
  hybridWeight?: number; // 0-1, weight for keyword search (0 = pure vector, 1 = pure keyword)
}

interface SearchResult {
  id: string;
  title: string;
  body: string;
  metadata: Record<string, any>;
  score: number;
  snippet: string;
}

/**
 * POST /search - Vector similarity search with optional filters
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const {
      query: searchQuery,
      topK = 5,
      threshold = 0,
      filters = {},
      hybridWeight = 0,
    } = req.body as SearchRequest;

    if (!searchQuery || typeof searchQuery !== 'string') {
      return res.status(400).json({ error: 'Query string is required' });
    }

    if (topK < 1 || topK > 100) {
      return res.status(400).json({ error: 'topK must be between 1 and 100' });
    }

    // Get query embedding
    const queryEmbedding = await getEmbedding(searchQuery);

    // Build dynamic filter conditions
    const conditions: string[] = [];
    const params: any[] = [`[${queryEmbedding.join(',')}]`];
    let paramIndex = 2;

    if (filters.category) {
      conditions.push(`d.metadata->>'category' = $${paramIndex}`);
      params.push(filters.category);
      paramIndex++;
    }

    if (filters.tags && filters.tags.length > 0) {
      conditions.push(`d.metadata->'tags' ?| $${paramIndex}`);
      params.push(filters.tags);
      paramIndex++;
    }

    if (filters.dateFrom) {
      conditions.push(`d.created_at >= $${paramIndex}`);
      params.push(filters.dateFrom);
      paramIndex++;
    }

    if (filters.dateTo) {
      conditions.push(`d.created_at <= $${paramIndex}`);
      params.push(filters.dateTo);
      paramIndex++;
    }

    const whereClause = conditions.length > 0
      ? `WHERE ${conditions.join(' AND ')}`
      : '';

    // Hybrid search: combine vector similarity with keyword search
    let sql: string;

    if (hybridWeight > 0) {
      // Hybrid search with ts_vector
      params.push(searchQuery);
      const keywordParamIndex = paramIndex;
      paramIndex++;
      params.push(topK);
      params.push(threshold);

      sql = `
        WITH vector_scores AS (
          SELECT
            d.id,
            d.title,
            d.body,
            d.metadata,
            1 - (e.embedding <=> $1::vector) as vector_score
          FROM documents d
          JOIN document_embeddings e ON d.id = e.doc_id
          ${whereClause}
        ),
        keyword_scores AS (
          SELECT
            id,
            ts_rank(to_tsvector('english', body), plainto_tsquery('english', $${keywordParamIndex})) as keyword_score
          FROM documents
        )
        SELECT
          v.id,
          v.title,
          v.body,
          v.metadata,
          (v.vector_score * (1 - ${hybridWeight}) + COALESCE(k.keyword_score, 0) * ${hybridWeight}) as score
        FROM vector_scores v
        LEFT JOIN keyword_scores k ON v.id = k.id
        WHERE v.vector_score >= $${paramIndex}
        ORDER BY score DESC
        LIMIT $${paramIndex - 1}
      `;
    } else {
      // Pure vector search
      params.push(topK);
      params.push(threshold);

      sql = `
        SELECT
          d.id,
          d.title,
          d.body,
          d.metadata,
          1 - (e.embedding <=> $1::vector) as score
        FROM documents d
        JOIN document_embeddings e ON d.id = e.doc_id
        ${whereClause}
        ORDER BY e.embedding <=> $1::vector
        LIMIT $${paramIndex}
      `;

      // Add threshold filter if needed
      if (threshold > 0) {
        sql = sql.replace(
          'ORDER BY',
          `HAVING 1 - (e.embedding <=> $1::vector) >= $${paramIndex + 1} ORDER BY`
        );
      }
    }

    const result = await query(sql, params, 'search');

    // Format results with snippets
    const results: SearchResult[] = result.rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      metadata: row.metadata,
      score: parseFloat(row.score),
      snippet: createSnippet(row.body, 200),
    }));

    res.json({
      query: searchQuery,
      results,
      total: results.length,
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({
      error: 'Search failed',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Create a text snippet from the body
 */
function createSnippet(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }
  const truncated = text.substring(0, maxLength);
  const lastSpace = truncated.lastIndexOf(' ');
  return truncated.substring(0, lastSpace) + '...';
}

export default router;
