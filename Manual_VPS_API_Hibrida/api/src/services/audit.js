import { pool } from '../db/pg.js';

/**
 * Registra en tb_logs un evento que NO cambia datos (READ, AUTH, DENIED, ERROR...).
 * Usa una conexión propia (autocommit): si la transacción principal falla y se
 * revierte, este evento de todos modos queda guardado.
 * Nunca lanza error: si la bitácora no está disponible solo se avisa en consola.
 */
export async function logEvent(ctx, e) {
  try {
    await pool.query(
      `SELECT fn_log_event($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [ctx.requestId, e.operation, e.outcome, e.resource, e.description,
        ctx.actor?.id ?? null, ctx.actor?.role ?? 'not_registered', e.recordId ?? null,
        ctx.method ?? null, ctx.endpoint ?? null, e.httpStatus ?? null, ctx.ip ?? null,
        e.source ?? 'api', e.durationMs ?? null, ctx.jobId ?? null],
    );
  } catch (err) {
    console.error(`[audit] no se pudo registrar el evento ${ctx.requestId}:`, err.message);
  }
}
