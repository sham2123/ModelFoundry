import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

import searchRouter from './routes/search';
import documentsRouter from './routes/documents';
import { requestLogger, errorLogger } from './middleware/logging';
import { metricsMiddleware, metricsHandler } from './middleware/metrics';
import { healthCheck as dbHealthCheck, closePool } from './services/database';
import { checkEmbedderHealth, triggerIngestion } from './services/embedder';

// Load environment variables
dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '3000');

// Middleware
app.use(cors());
app.use(express.json());
app.use(requestLogger);
app.use(metricsMiddleware);

// Routes
app.use('/search', searchRouter);
app.use('/doc', documentsRouter);

// Health check endpoint
app.get('/health', async (req, res) => {
  const dbHealthy = await dbHealthCheck();
  const embedderHealthy = await checkEmbedderHealth();

  const status = dbHealthy && embedderHealthy ? 'healthy' : 'degraded';
  const statusCode = status === 'healthy' ? 200 : 503;

  res.status(statusCode).json({
    status,
    services: {
      database: dbHealthy ? 'up' : 'down',
      embedder: embedderHealthy ? 'up' : 'down',
    },
    timestamp: new Date().toISOString(),
  });
});

// Ingest endpoint - triggers corpus ingestion
app.post('/ingest', async (req, res) => {
  try {
    const { corpusPath, clearExisting = true } = req.body;
    const result = await triggerIngestion(corpusPath, clearExisting);
    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error('Ingestion error:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Ingestion failed',
    });
  }
});

// Metrics endpoint
app.get('/metrics', metricsHandler);

// Error handler
app.use(errorLogger);
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  res.status(500).json({
    error: 'Internal server error',
    message: err.message,
  });
});

// Graceful shutdown
const shutdown = async () => {
  console.log('Shutting down gracefully...');
  await closePool();
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
app.listen(PORT, () => {
  console.log(`ModelFoundry API running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`Metrics: http://localhost:${PORT}/metrics`);
});

export default app;
