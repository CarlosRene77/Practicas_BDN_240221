import { HttpError } from '../utils/httpError.js';
import { isMongoUnavailable } from '../db/mongo.js';

const PG_CONNECTION_CODES = new Set(['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', '57P01', '57P03', '08006', '08001']);

/** Convierte cualquier error en una respuesta JSON coherente, sin stack traces. */
export function errorHandler(err, req, res, _next) {
  let status = 500;
  let body = { error: 'INTERNAL_ERROR', message: 'Error interno del servidor' };

  if (err instanceof HttpError) {
    status = err.status;
    body = { error: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) };
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    body = { error: 'INVALID_JSON', message: 'El cuerpo no es un JSON válido' };
  } else if (err.code === '23505') {
    status = 409;
    body = { error: 'CONFLICT', message: 'Ya existe un registro con ese valor único', details: { constraint: err.constraint } };
  } else if (err.code === '23503') {
    status = 409;
    body = { error: 'REFERENCE_ERROR', message: 'La referencia indicada no existe o está en uso', details: { constraint: err.constraint } };
  } else if (err.code === '23514' || err.code === '22P02' || err.code === '22003') {
    status = 422;
    body = { error: 'VALIDATION_ERROR', message: 'El valor no cumple las reglas de la base de datos', details: { constraint: err.constraint } };
  } else if (isMongoUnavailable(err)) {
    status = 503;
    body = { error: 'DEPENDENCY_UNAVAILABLE', message: 'MongoDB no está disponible en este momento' };
  } else if (err.name === 'MongoServerError' && err.code === 121) {
    status = 422;
    body = { error: 'VALIDATION_ERROR', message: 'El documento no cumple el JSON Schema de MongoDB' };
  } else if (err.name === 'MongoServerError' && err.code === 11000) {
    status = 409;
    body = { error: 'CONFLICT', message: 'Ya existe un documento con esos valores únicos' };
  } else if (PG_CONNECTION_CODES.has(err.code) || /timeout exceeded when trying to connect/i.test(err.message)) {
    status = 503;
    body = { error: 'DEPENDENCY_UNAVAILABLE', message: 'PostgreSQL no está disponible en este momento' };
  }

  if (status === 503) console.warn(`[${req.ctx?.requestId}] dependencia no disponible: ${err.name || err.code}`);
  else if (status >= 500) console.error(`[${req.ctx?.requestId}]`, err);
  if (req.ctx) req.ctx.errorCode = body.error;
  res.status(status).json({ ...body, request_id: req.ctx?.requestId });
}
