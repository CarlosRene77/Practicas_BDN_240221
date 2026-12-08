import { Router } from 'express';
import { z } from 'zod';
import { query, withAuditTx } from '../db/pg.js';
import { requireRole } from '../middleware/auth.js';
import { validate } from '../utils/validate.js';
import { paginationSchema, pageMeta } from '../utils/pagination.js';
import { notFound, unprocessable, conflict } from '../utils/httpError.js';
import { isAdmin } from '../utils/access.js';

export const categoriesRouter = Router();
const idParam = z.object({ id: z.coerce.number().int().positive() });
const FIELDS = 'c.id, c.name, c.description, c.sup_id_category, c.status, c.creation_date, c.last_update';

// GET /categories · público (los inactivos solo los ve un administrador)
const listSchema = paginationSchema.extend({
  parent_id: z.union([z.literal('root'), z.coerce.number().int().positive()]).optional(),
  q: z.string().trim().min(2).max(100).optional(),
  include_inactive: z.enum(['true', 'false']).transform((v) => v === 'true').default(false),
});

categoriesRouter.get('/', async (req, res) => {
  const f = validate(listSchema, req.query);
  const where = []; const params = [];
  if (!(f.include_inactive && isAdmin(req.user))) where.push('c.status');
  if (f.parent_id === 'root') where.push('c.sup_id_category IS NULL');
  else if (f.parent_id) { params.push(f.parent_id); where.push(`c.sup_id_category = $${params.length}`); }
  if (f.q) { params.push(`%${f.q}%`); where.push(`c.name ILIKE $${params.length}`); }
  const w = where.length ? where.join(' AND ') : 'true';
  const total = (await query(`SELECT count(*) AS n FROM tbc_categories c WHERE ${w}`, params)).rows[0].n;
  params.push(f.limit, (f.page - 1) * f.limit);
  const { rows } = await query(
    `SELECT ${FIELDS},
            (SELECT count(*) FROM tbd_products_categories pc WHERE pc.category_id = c.id AND pc.status) AS total_products
       FROM tbc_categories c WHERE ${w}
      ORDER BY c.name, c.id LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  req.ctx.auditResource = 'tbc_categories';
  res.json({ data: rows, meta: pageMeta(f, total) });
});

categoriesRouter.get('/:id', async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tbc_categories';
  req.ctx.auditRecordId = String(id);
  const { rows } = await query(
    `SELECT ${FIELDS},
            COALESCE((SELECT json_agg(json_build_object('id', s.id, 'name', s.name) ORDER BY s.name)
                        FROM tbc_categories s WHERE s.sup_id_category = c.id AND s.status), '[]') AS subcategories
       FROM tbc_categories c WHERE c.id = $1`, [id]);
  if (!rows[0] || (!rows[0].status && !isAdmin(req.user))) throw notFound('Categoría no encontrada');
  res.json(rows[0]);
});

// POST /categories · admin, superadmin
const bodySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).nullable().optional(),
  sup_id_category: z.number().int().positive().nullable().optional(),
}).strict();

async function assertParent(db, parentId, selfId) {
  if (parentId == null) return;
  if (parentId === selfId) throw unprocessable('Una categoría no puede ser su propia categoría superior');
  const { rows } = await db.query('SELECT status FROM tbc_categories WHERE id = $1', [parentId]);
  if (!rows[0] || !rows[0].status) throw unprocessable('La categoría superior no existe o está inactiva', [{ field: 'sup_id_category', message: 'No existe' }]);
  if (selfId) {
    // Evita ciclos: el nuevo padre no puede ser descendiente de esta categoría
    const { rowCount } = await db.query(
      `WITH RECURSIVE d AS (SELECT id FROM tbc_categories WHERE sup_id_category = $1
                            UNION SELECT c.id FROM tbc_categories c JOIN d ON c.sup_id_category = d.id)
       SELECT 1 FROM d WHERE id = $2`, [selfId, parentId]);
    if (rowCount) throw unprocessable('La categoría superior no puede ser una subcategoría de esta');
  }
}

categoriesRouter.post('/', requireRole('admin', 'superadmin'), async (req, res) => {
  const data = validate(bodySchema, req.body);
  req.ctx.auditResource = 'tbc_categories';
  const cat = await withAuditTx(req.ctx, async (db) => {
    await assertParent(db, data.sup_id_category);
    const { rows } = await db.query(
      `INSERT INTO tbc_categories (name, description, sup_id_category) VALUES ($1, $2, $3) RETURNING *`,
      [data.name, data.description ?? null, data.sup_id_category ?? null]);
    return rows[0];
  });
  req.ctx.auditRecordId = String(cat.id);
  res.status(201).json(cat);
});

// PATCH /categories/:id · admin, superadmin
categoriesRouter.patch('/:id', requireRole('admin', 'superadmin'), async (req, res) => {
  const { id } = validate(idParam, req.params);
  const data = validate(bodySchema.partial().extend({ status: z.boolean().optional() })
    .refine((v) => Object.keys(v).length > 0, { message: 'Envía al menos un campo' }), req.body);
  req.ctx.auditResource = 'tbc_categories';
  req.ctx.auditRecordId = String(id);
  const cat = await withAuditTx(req.ctx, async (db) => {
    const exists = await db.query('SELECT 1 FROM tbc_categories WHERE id = $1 FOR UPDATE', [id]);
    if (!exists.rowCount) throw notFound('Categoría no encontrada');
    if (data.sup_id_category !== undefined) await assertParent(db, data.sup_id_category, id);
    const keys = Object.keys(data);
    const { rows } = await db.query(
      `UPDATE tbc_categories SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE id = $1 RETURNING *`,
      [id, ...keys.map((k) => data[k])]);
    return rows[0];
  });
  res.json(cat);
});

// DELETE /categories/:id · admin, superadmin · baja lógica; no se permite si tiene subcategorías activas
categoriesRouter.delete('/:id', requireRole('admin', 'superadmin'), async (req, res) => {
  const { id } = validate(idParam, req.params);
  req.ctx.auditResource = 'tbc_categories';
  req.ctx.auditRecordId = String(id);
  await withAuditTx(req.ctx, async (db) => {
    const { rows } = await db.query('SELECT status FROM tbc_categories WHERE id = $1 FOR UPDATE', [id]);
    if (!rows[0]) throw notFound('Categoría no encontrada');
    const subs = await db.query('SELECT 1 FROM tbc_categories WHERE sup_id_category = $1 AND status LIMIT 1', [id]);
    if (subs.rowCount) throw conflict('La categoría tiene subcategorías activas; desactívalas primero');
    await db.query('UPDATE tbc_categories SET status = false WHERE id = $1 AND status', [id]);
  });
  res.status(204).end();
});
