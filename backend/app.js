import express from 'express';
import apiRouter from './routes/api.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

/**
 * Creates the Express application with modular REST API routes and error handlers.
 * Shared between the standalone Node server (backend/server.js) and Vercel Serverless (api/index.js).
 */
export function createApiApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', apiRouter);
  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}
