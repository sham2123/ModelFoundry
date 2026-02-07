import { Router, Request, Response } from 'express';
import { query, getClient } from '../services/database';

const router = Router();

interface Document {
  id: string;
  title: string;
  body: string;
  metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
}

/**
 * GET /doc/:id - Get document by ID
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({ error: 'Invalid document ID format' });
    }

    const result = await query<Document>(
      `SELECT id, title, body, metadata, created_at, updated_at
       FROM documents
       WHERE id = $1`,
      [id],
      'get_document'
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Get document error:', error);
    res.status(500).json({
      error: 'Failed to retrieve document',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /doc - List all documents (paginated)
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const offset = (page - 1) * limit;

    const [documents, countResult] = await Promise.all([
      query<Document>(
        `SELECT id, title, body, metadata, created_at, updated_at
         FROM documents
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset],
        'list_documents'
      ),
      query<{ count: string }>(
        'SELECT COUNT(*) as count FROM documents',
        [],
        'count_documents'
      ),
    ]);

    const total = parseInt(countResult.rows[0].count);
    const totalPages = Math.ceil(total / limit);

    res.json({
      documents: documents.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    });
  } catch (error) {
    console.error('List documents error:', error);
    res.status(500).json({
      error: 'Failed to list documents',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /doc - Create a new document (without embedding)
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { title, body, metadata = {} } = req.body;

    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'Title is required' });
    }

    if (!body || typeof body !== 'string') {
      return res.status(400).json({ error: 'Body is required' });
    }

    const result = await query<Document>(
      `INSERT INTO documents (title, body, metadata)
       VALUES ($1, $2, $3)
       RETURNING id, title, body, metadata, created_at, updated_at`,
      [title, body, JSON.stringify(metadata)],
      'create_document'
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Create document error:', error);
    res.status(500).json({
      error: 'Failed to create document',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * PUT /doc/:id - Update a document
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { title, body, metadata } = req.body;

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({ error: 'Invalid document ID format' });
    }

    // Build dynamic update
    const updates: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (title !== undefined) {
      updates.push(`title = $${paramIndex}`);
      params.push(title);
      paramIndex++;
    }

    if (body !== undefined) {
      updates.push(`body = $${paramIndex}`);
      params.push(body);
      paramIndex++;
    }

    if (metadata !== undefined) {
      updates.push(`metadata = $${paramIndex}`);
      params.push(JSON.stringify(metadata));
      paramIndex++;
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    params.push(id);

    const result = await query<Document>(
      `UPDATE documents
       SET ${updates.join(', ')}
       WHERE id = $${paramIndex}
       RETURNING id, title, body, metadata, created_at, updated_at`,
      params,
      'update_document'
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Update document error:', error);
    res.status(500).json({
      error: 'Failed to update document',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * DELETE /doc/:id - Delete a document
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(id)) {
      return res.status(400).json({ error: 'Invalid document ID format' });
    }

    const result = await query(
      'DELETE FROM documents WHERE id = $1 RETURNING id',
      [id],
      'delete_document'
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Document not found' });
    }

    res.status(204).send();
  } catch (error) {
    console.error('Delete document error:', error);
    res.status(500).json({
      error: 'Failed to delete document',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;
