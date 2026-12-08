import { Router } from 'express';
import { pingPostgres } from '../db/pg.js';
import { pingMongo } from '../db/mongo.js';

export const healthRouter = Router();

// Estado del servicio y de sus dependencias. No expone secretos ni versiones internas.
healthRouter.get('/health', async (req, res) => {
  const checks = {};
  try {
    checks.postgresql = { status: 'up', latency_ms: await pingPostgres() };
  } catch {
    checks.postgresql = { status: 'down' };
  }
  try {
    checks.mongodb = { status: 'up', latency_ms: await pingMongo() };
  } catch {
    checks.mongodb = { status: 'down' };
  }
  const ok = Object.values(checks).every((c) => c.status === 'up');
  res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'degraded', time: new Date().toISOString(), checks });
});
