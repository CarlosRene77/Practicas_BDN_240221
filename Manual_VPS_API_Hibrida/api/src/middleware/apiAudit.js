import { logEvent } from '../services/audit.js';

const OPERATION_BY_METHOD = { GET: 'READ', POST: 'CREATE', PUT: 'UPDATE', PATCH: 'UPDATE', DELETE: 'DELETE' };

function outcomeFor(status) {
  if (status === 401 || status === 403) return 'DENIED';
  if (status === 202) return 'PENDING';
  if (status >= 400) return 'ERROR';
  return 'SUCCESS';
}

/**
 * Evento de SOLICITUD: uno por cada petición a /api/v1, al terminar la respuesta.
 * Se distingue de los eventos de CAMBIO DE DATOS (los generan los triggers con el
 * mismo request_id), así una consulta por request_id reconstruye toda la operación.
 */
export function apiAudit(req, res, next) {
  res.on('finish', () => {
    const ctx = req.ctx;
    const durationMs = Number((process.hrtime.bigint() - ctx.startedAt) / 1000000n);
    const isAuth = ctx.endpoint.includes('/auth/');
    const resource = ctx.auditResource
      || ctx.endpoint.replace(/^\/api\/v1\//, '').split('/')[0] || 'api';
    logEvent(ctx, {
      operation: isAuth ? 'AUTH' : (OPERATION_BY_METHOD[req.method] || 'OTHER'),
      outcome: outcomeFor(res.statusCode),
      resource,
      recordId: ctx.auditRecordId,
      httpStatus: res.statusCode,
      durationMs,
      description: ctx.auditDescription
        ? `${ctx.auditDescription} -> ${res.statusCode}${ctx.errorCode ? ` (${ctx.errorCode})` : ''}`
        : `${req.method} ${ctx.endpoint} -> ${res.statusCode}${ctx.errorCode ? ` (${ctx.errorCode})` : ''}`,
    });
  });
  next();
}
