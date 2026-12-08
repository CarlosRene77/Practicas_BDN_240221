import { randomUUID } from 'node:crypto';

/**
 * Crea el contexto de cada solicitud: request_id generado por el servidor,
 * IP de origen (respetando solo los proxies de confianza), método y ruta.
 * El request_id se devuelve en el encabezado X-Request-Id.
 */
export function requestContext(req, res, next) {
  const requestId = `req-${randomUUID()}`;
  req.ctx = {
    requestId,
    ip: req.ip?.replace(/^::ffff:/, '') ?? null,
    method: req.method,
    endpoint: req.originalUrl.split('?')[0],
    actor: null,
    startedAt: process.hrtime.bigint(),
  };
  res.setHeader('X-Request-Id', requestId);
  next();
}
