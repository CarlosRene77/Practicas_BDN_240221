// col_users_adress · /users/{uid}/addresses
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pg.js';
import { col, toObjectId, toApi, notQuarantined } from '../db/mongo.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { paginationSchema, pageMeta } from '../utils/pagination.js';
import { notFound, forbidden, conflict } from '../utils/httpError.js';
import { getSqlUser, isAdmin } from '../utils/access.js';
import { logMongo, diff } from '../services/mongoAudit.js';

export const addressesRouter = Router({ mergeParams: true });
const COLLECTION = 'col_users_adress';

const uidParam = z.object({ uid: z.coerce.number().int().positive() });

/**
 * Reglas de acceso:
 *  - el propio usuario: todo sobre sus domicilios
 *  - admin / superadmin: todo
 *  - support: solo lectura
 *  - cualquier otro: 404 (no se revela si el usuario existe)
 * Además el usuario debe existir en PostgreSQL: así no se crean documentos huérfanos.
 */
async function resolveOwner(req, write) {
  const { uid } = validate(uidParam, req.params);
  const me = req.user;
  const self = me.id === uid;
  if (!self && !isAdmin(me)) {
    if (me.role === 'support') { if (write) throw forbidden('Soporte solo puede consultar domicilios'); }
    else throw notFound('Usuario no encontrado');
  }
  const sqlUser = await getSqlUser({ query }, uid);
  if (!sqlUser) throw notFound('Usuario no encontrado');
  if (write && !sqlUser.status) throw conflict('La cuenta está dada de baja; no se pueden modificar sus domicilios');
  req.ctx.auditResource = COLLECTION;
  return uid;
}

const addressFields = {
  label: z.string().trim().min(1).max(60),
  recipient_name: z.string().trim().min(2).max(150),
  phone: z.string().trim().regex(/^[0-9+ -]{7,25}$/, 'Teléfono inválido'),
  street: z.string().trim().min(3).max(200),
  ext_number: z.string().trim().max(20),
  int_number: z.string().trim().max(20),
  neighborhood: z.string().trim().max(120),
  city: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(120),
  zip: z.string().trim().regex(/^\d{5}$/, 'Código postal de 5 dígitos'),
  country: z.string().trim().length(2).toUpperCase(),
  references: z.string().trim().max(500),
  location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict(),
  is_default: z.boolean(),
};
const createSchema = z.object({
  ...addressFields,
  label: addressFields.label.default('Casa'),
  country: addressFields.country.default('MX'),
  is_default: addressFields.is_default.default(false),
  recipient_name: addressFields.recipient_name.optional(),
  phone: addressFields.phone.optional(),
  ext_number: addressFields.ext_number.optional(),
  int_number: addressFields.int_number.optional(),
  neighborhood: addressFields.neighborhood.optional(),
  references: addressFields.references.optional(),
  location: addressFields.location.optional(),
}).strict();
const patchSchema = z.object(Object.fromEntries(Object.entries(addressFields).map(([k, v]) => [k, v.optional()])))
  .strict().refine((v) => Object.keys(v).length > 0, { message: 'Envía al menos un campo' });

// ---------------------------------------------------------------------
addressesRouter.get('/', requireAuth, async (req, res) => {
  const uid = await resolveOwner(req, false);
  const f = validate(paginationSchema.extend({
    include_inactive: z.enum(['true', 'false']).transform((v) => v === 'true').default(false),
  }), req.query);
  const filter = { user_id: uid, ...notQuarantined };
  if (!f.include_inactive) filter.status = { $ne: false };
  const [total, docs] = await Promise.all([
    col.addresses().countDocuments(filter),
    col.addresses().find(filter).sort({ is_default: -1, created_at: -1, _id: -1 })
      .skip((f.page - 1) * f.limit).limit(f.limit).toArray(),
  ]);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'READ', description: `Consulta de domicilios del usuario ${uid}: ${docs.length} de ${total}` });
  res.json({ data: docs.map(toApi), meta: pageMeta(f, total) });
});

addressesRouter.get('/:id', requireAuth, async (req, res) => {
  const uid = await resolveOwner(req, false);
  const _id = toObjectId(req.params.id);
  const doc = await col.addresses().findOne({ _id, user_id: uid, ...notQuarantined });
  if (!doc) throw notFound('Domicilio no encontrado');
  req.ctx.auditRecordId = String(_id);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'READ', recordId: _id, description: `Consulta del domicilio ${_id}` });
  res.json(toApi(doc));
});

addressesRouter.post('/', requireAuth, async (req, res) => {
  const uid = await resolveOwner(req, true);
  const data = validate(createSchema, req.body);
  const active = await col.addresses().countDocuments({ user_id: uid, status: { $ne: false }, ...notQuarantined });
  if (active >= 10) throw conflict('Máximo 10 domicilios activos por usuario');
  const now = new Date();
  const doc = { user_id: uid, ...data, is_default: data.is_default || active === 0, status: true, created_at: now, updated_at: now };
  if (doc.is_default) await col.addresses().updateMany({ user_id: uid, is_default: true }, { $set: { is_default: false, updated_at: now } });
  const { insertedId } = await col.addresses().insertOne(doc);
  req.ctx.auditRecordId = String(insertedId);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'CREATE', recordId: insertedId, after: doc, description: `Domicilio creado para el usuario ${uid}` });
  res.status(201).json(toApi({ _id: insertedId, ...doc }));
});

addressesRouter.patch('/:id', requireAuth, async (req, res) => {
  const uid = await resolveOwner(req, true);
  const _id = toObjectId(req.params.id);
  const data = validate(patchSchema, req.body);
  // El filtro incluye user_id: un domicilio de otro usuario responde 404
  const before = await col.addresses().findOne({ _id, user_id: uid, status: { $ne: false }, ...notQuarantined });
  if (!before) throw notFound('Domicilio no encontrado');
  const now = new Date();
  if (data.is_default === true) await col.addresses().updateMany({ user_id: uid, is_default: true, _id: { $ne: _id } }, { $set: { is_default: false, updated_at: now } });
  const after = await col.addresses().findOneAndUpdate({ _id }, { $set: { ...data, updated_at: now } }, { returnDocument: 'after' });
  req.ctx.auditRecordId = String(_id);
  const d = diff(before, after);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'UPDATE', recordId: _id, before: d.before, after: d.after, description: `Domicilio ${_id} actualizado` });
  res.json(toApi(after));
});

// Baja lógica: los pedidos guardan su propia copia del domicilio en PostgreSQL,
// así que desactivarlo no afecta pedidos históricos.
addressesRouter.delete('/:id', requireAuth, async (req, res) => {
  const uid = await resolveOwner(req, true);
  const _id = toObjectId(req.params.id);
  const before = await col.addresses().findOne({ _id, user_id: uid, status: { $ne: false }, ...notQuarantined });
  if (!before) throw notFound('Domicilio no encontrado');
  const now = new Date();
  const after = await col.addresses().findOneAndUpdate({ _id }, { $set: { status: false, is_default: false, updated_at: now } }, { returnDocument: 'after' });
  if (before.is_default) {
    // otro domicilio activo pasa a ser el predeterminado
    await col.addresses().findOneAndUpdate({ user_id: uid, status: { $ne: false }, ...notQuarantined }, { $set: { is_default: true, updated_at: now } }, { sort: { created_at: -1 } });
  }
  req.ctx.auditRecordId = String(_id);
  await logMongo(req.ctx, { collection: COLLECTION, operation: 'DELETE', recordId: _id, before: { status: true }, after: { status: false }, description: `Baja lógica del domicilio ${_id}` });
  res.json({ message: 'Domicilio dado de baja (baja lógica)', address: toApi(after) });
});
