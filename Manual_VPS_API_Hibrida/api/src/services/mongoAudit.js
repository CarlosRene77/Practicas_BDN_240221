import { randomUUID } from 'node:crypto';
import { appendFile, readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { col } from '../db/mongo.js';
import { config } from '../config.js';

const SENSITIVE = ['password', 'password_hash', 'token', 'card_number', 'provider_method_ref'];

function redact(obj) {
  if (!obj || typeof obj !== 'object') return obj ?? null;
  const out = JSON.parse(JSON.stringify(obj));
  for (const k of SENSITIVE) delete out[k];
  if (out._id) { out.id = String(out._id); delete out._id; }
  delete out.quarantine;
  return out;
}

/** Solo los campos que cambiaron entre before y after. */
export function diff(before, after) {
  const b = redact(before) || {}; const a = redact(after) || {};
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  const out = { before: {}, after: {} };
  for (const k of keys) {
    if (['updated_at', 'id'].includes(k)) continue;
    if (JSON.stringify(b[k]) !== JSON.stringify(a[k])) { out.before[k] = b[k] ?? null; out.after[k] = a[k] ?? null; }
  }
  return out;
}

function buildEvent(ctx, e) {
  return {
    event_id: `evt-${randomUUID()}`,
    request_id: ctx.requestId ?? null,
    job_id: ctx.jobId ?? null,
    occurred_at: new Date(),
    engine: 'mongodb',
    source: e.source ?? ctx.source ?? 'api',
    collection: e.collection,
    record_id: e.recordId != null ? String(e.recordId) : null,
    operation: e.operation,
    method: ctx.method ?? null,
    endpoint: ctx.endpoint ?? null,
    actor_id: ctx.actor?.id ?? null,
    actor_role: ctx.actor?.role ?? 'not_registered',
    ip: ctx.ip ?? null,
    before: e.before !== undefined ? redact(e.before) : null,
    after: e.after !== undefined ? redact(e.after) : null,
    outcome: e.outcome ?? 'SUCCESS',
    http_status: e.httpStatus ?? null,
    description: String(e.description).slice(0, 2000),
    duration_ms: e.durationMs ?? null,
  };
}

/**
 * Registra un evento en col_logs. Si MongoDB no responde, lo guarda en un archivo
 * local (JSON por línea) y flushPendingMongoLogs() lo reenvía después.
 * Nunca lanza error.
 */
export async function logMongo(ctx, e) {
  const event = buildEvent(ctx, e);
  try {
    await col.logs().insertOne(event);
  } catch (err) {
    try {
      await mkdir(dirname(config.auditFallbackFile), { recursive: true });
      await appendFile(config.auditFallbackFile, JSON.stringify({ ...event, occurred_at: event.occurred_at.toISOString() }) + '\n');
      console.warn(`[audit] col_logs no disponible (${err.name}); evento ${event.event_id} guardado en ${config.auditFallbackFile}`);
    } catch (fileErr) {
      console.error('[audit] no se pudo guardar el evento ni en MongoDB ni en archivo:', fileErr.message);
    }
  }
  return event.event_id;
}

/** Reenvía a col_logs los eventos guardados en el archivo alterno. Idempotente por event_id. */
export async function flushPendingMongoLogs() {
  let text;
  try { text = await readFile(config.auditFallbackFile, 'utf8'); } catch { return 0; }
  const lines = text.split('\n').filter(Boolean);
  if (!lines.length) return 0;
  const docs = lines.map((l) => { const d = JSON.parse(l); d.occurred_at = new Date(d.occurred_at); return d; });
  for (const d of docs) {
    try { await col.logs().insertOne(d); } catch (err) { if (err.code !== 11000) throw err; } // 11000 = ya estaba
  }
  await writeFile(config.auditFallbackFile, '');
  console.log(`[audit] ${docs.length} eventos pendientes reenviados a col_logs`);
  return docs.length;
}
