import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pg.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { conflict, notFound, unprocessable } from '../utils/httpError.js';
import { LIMITS, startJob, getJob, listJobs, runningJob, cancelJob, loadCatalogs, simulationStats } from '../services/simulation.js';

/**
 * Simulación masiva — SOLO superadmin.
 * Un job corre en segundo plano: la API responde 202 con el job_id y se consulta el avance.
 * Cada cambio queda en tb_logs (source = simulation, job_id) y en col_logs.
 */
export const simulationRouter = Router();
simulationRouter.use(requireRole('superadmin'));
simulationRouter.use((req, res, next) => { req.ctx.auditResource = 'simulation'; next(); });

const jobSchema = z.object({
  users: z.number().int().min(0).max(LIMITS.users).default(0),
  products: z.number().int().min(0).max(LIMITS.products).default(0),
  orders: z.number().int().min(0).max(LIMITS.orders).default(0),
  seed: z.number().int().min(0).max(2 ** 31 - 1).optional(),
  country: z.string().trim().length(2).toUpperCase().optional(),
}).strict()
  .refine((j) => j.users + j.products + j.orders > 0, { message: 'Indica al menos una cantidad mayor a 0', path: ['users'] })
  .refine((j) => j.users + j.products + j.orders <= LIMITS.total, { message: `La suma no puede pasar de ${LIMITS.total}`, path: ['orders'] });

const view = (j) => j && ({
  job_id: j.job_id, status: j.status, params: j.params, requested_by: j.requested_by, request_id: j.request_id,
  created_at: j.created_at, started_at: j.started_at, finished_at: j.finished_at, duration_ms: j.duration_ms,
  throughput_per_s: j.throughput_per_s ?? null,
  progress: {
    users: `${j.progress.users}/${j.params.users}`, products: `${j.progress.products}/${j.params.products}`, orders: `${j.progress.orders}/${j.params.orders}`,
    percent: Math.round(((j.progress.users + j.progress.products + j.progress.orders) / (j.params.users + j.params.products + j.params.orders)) * 100),
  },
  created_sql: j.created, created_mongo: j.mongo, errors: j.errors,
});

// POST /simulation/jobs — inicia una simulación (202 Accepted)
simulationRouter.post('/jobs', async (req, res) => {
  const params = validate(jobSchema, req.body);
  const busy = runningJob();
  if (busy) throw conflict('Ya hay una simulación en curso; espera a que termine o cancélala', [{ field: 'job_id', message: busy.job_id }]);
  const job = startJob(req.ctx, params);
  req.ctx.auditRecordId = job.job_id;
  req.ctx.auditDescription = `Simulación solicitada ${job.job_id}: ${params.users} usuarios, ${params.products} productos, ${params.orders} pedidos`;
  res.status(202).location(`/api/v1/simulation/jobs/${job.job_id}`)
    .json({ ...view(job), status_url: `/api/v1/simulation/jobs/${job.job_id}` });
});

// GET /simulation/jobs — simulaciones de esta ejecución del servidor
simulationRouter.get('/jobs', (req, res) => {
  res.json({ running: runningJob()?.job_id ?? null, data: listJobs().map(view) });
});

// GET /simulation/jobs/:jobId — avance; si el servidor se reinició, se reconstruye desde la bitácora
simulationRouter.get('/jobs/:jobId', async (req, res) => {
  const { jobId } = validate(z.object({ jobId: z.string().regex(/^job-[0-9a-f-]{36}$/, 'Formato: job-<uuid>') }), req.params);
  req.ctx.auditRecordId = jobId;
  const job = getJob(jobId);
  if (job) return res.json(view(job));
  const { rows } = await query(`SELECT occurred_at, outcome, description, duration_ms FROM tb_logs
     WHERE job_id = $1 AND operation = 'SIMULATION' ORDER BY occurred_at`, [jobId]);
  if (!rows.length) throw notFound('Simulación no encontrada');
  const { rows: [c] } = await query('SELECT count(*)::int AS total FROM tb_logs WHERE job_id = $1', [jobId]);
  res.json({ job_id: jobId, status: rows.length > 1 ? 'finished (desde bitácora)' : 'interrupted', events: rows, audit_events: c.total });
});

// POST /simulation/jobs/:jobId/cancel — detiene la simulación al terminar la unidad en curso
simulationRouter.post('/jobs/:jobId/cancel', (req, res) => {
  const job = cancelJob(req.params.jobId);
  if (!job) throw notFound('Simulación no encontrada');
  if (!['queued', 'running'].includes(job.status) && !job.cancel_requested) throw conflict(`La simulación ya terminó (${job.status})`);
  req.ctx.auditRecordId = job.job_id;
  res.json({ job_id: job.job_id, status: job.status, cancel_requested: true });
});

// GET /simulation/catalogs — catálogos del generador (tbc_gen_*)
simulationRouter.get('/catalogs', async (req, res) => {
  const { country } = validate(z.object({ country: z.string().trim().length(2).toUpperCase().optional() }).strict(), req.query);
  const cat = await loadCatalogs(country);
  if (!cat.given.length) throw unprocessable(`Los catálogos del generador no tienen datos del país ${cat.country}`);
  const top = (rows, key) => [...rows].sort((a, b) => b.weight - a.weight).slice(0, 5).map((r) => r[key]);
  res.json({
    country: cat.country,
    tbc_gen_given_names: { total: cat.given.length, hombres: cat.given.filter((g) => g.gender === 'Hombre').length, mujeres: cat.given.filter((g) => g.gender === 'Mujer').length, mas_frecuentes: top(cat.given, 'name') },
    tbc_gen_family_names: { total: cat.family.length, mas_frecuentes: top(cat.family, 'name') },
    tbc_gen_email_domains: { total: cat.domains.length, mas_frecuentes: top(cat.domains, 'domain') },
    tbc_gen_phone_area_codes: { total: cat.areas.length, mas_frecuentes: top(cat.areas, 'area_code') },
    limits: LIMITS,
  });
});

// GET /simulation/statistics — datos simulados en ambos motores y eventos de auditoría
simulationRouter.get('/statistics', async (req, res) => {
  res.json({ running: runningJob()?.job_id ?? null, ...(await simulationStats()) });
});
