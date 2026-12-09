import { unprocessable } from './httpError.js';

/** Valida con un esquema Zod; si falla lanza 422 con la lista de campos. */
export function validate(schema, data) {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ field: i.path.join('.') || '(body)', message: i.message }));
    throw unprocessable('Datos inválidos', details);
  }
  return result.data;
}
