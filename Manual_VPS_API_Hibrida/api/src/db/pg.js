import pg from 'pg';
import { config } from '../config.js';

// numeric -> número JS (precios, totales); bigint (COUNT) -> número
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));

export const pool = new pg.Pool({ ...config.pg, connectionTimeoutMillis: 5000, idleTimeoutMillis: 30000 });

pool.on('error', (err) => console.error('[pg] error en conexión inactiva:', err.message));

/** Consulta simple (autocommit). Para lecturas. */
export function query(text, params) {
  return pool.query(text, params);
}

/**
 * Ejecuta `work(client)` dentro de una transacción con el contexto de auditoría
 * cargado. Así los triggers de PostgreSQL saben qué usuario real, con qué rol y
 * en qué solicitud (request_id) hizo cada cambio.
 */
export async function withAuditTx(ctx, work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'SELECT fn_set_audit_context($1, $2, $3, $4, $5, $6, $7, $8)',
      [ctx.requestId, ctx.actor?.id ?? null, ctx.actor?.role ?? 'not_registered', ctx.ip ?? null,
        ctx.method ?? null, ctx.endpoint ?? null, ctx.source ?? 'api', ctx.jobId ?? null],
    );
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function pingPostgres() {
  const start = Date.now();
  await pool.query('SELECT 1');
  return Date.now() - start;
}
