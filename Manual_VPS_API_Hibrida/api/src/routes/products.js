import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pg.js';
import { validate } from '../utils/validate.js';
import { paginationSchema, pageMeta } from '../utils/pagination.js';
import { notFound } from '../utils/httpError.js';

export const productsRouter = Router();

// Solo se permite ordenar por estas columnas (evita inyección SQL en ORDER BY)
const SORTS = { name: 'p.name', price: 'p.current_price', created: 'p.creation_date', id: 'p.id' };

const listSchema = paginationSchema.extend({
  q: z.string().trim().min(2).max(100).optional(),
  category_id: z.coerce.number().int().positive().optional(),
  min_price: z.coerce.number().min(0).optional(),
  max_price: z.coerce.number().min(0).optional(),
  sort: z.enum(Object.keys(SORTS)).default('id'),
  order: z.enum(['asc', 'desc']).default('asc'),
}).refine((v) => v.min_price === undefined || v.max_price === undefined || v.min_price <= v.max_price,
  { message: 'min_price no puede ser mayor que max_price', path: ['min_price'] });

const PUBLIC_FIELDS = 'p.id, p.sku, p.name, p.description, p.current_price, p.current_stock';

// Catálogo público: visible para todos, incluido el visitante sin sesión.
productsRouter.get('/', async (req, res) => {
  const f = validate(listSchema, req.query);
  const where = ['p.status = true'];
  const params = [];
  if (f.q) { params.push(`%${f.q}%`); where.push(`(p.name ILIKE $${params.length} OR p.sku ILIKE $${params.length})`); }
  if (f.category_id) { params.push(f.category_id); where.push(`EXISTS (SELECT 1 FROM tbd_products_categories pc WHERE pc.product_id = p.id AND pc.category_id = $${params.length} AND pc.status)`); }
  if (f.min_price !== undefined) { params.push(f.min_price); where.push(`p.current_price >= $${params.length}`); }
  if (f.max_price !== undefined) { params.push(f.max_price); where.push(`p.current_price <= $${params.length}`); }
  const whereSql = where.join(' AND ');

  const total = (await query(`SELECT count(*) AS n FROM tb_products p WHERE ${whereSql}`, params)).rows[0].n;
  params.push(f.limit, (f.page - 1) * f.limit);
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS} FROM tb_products p WHERE ${whereSql}
      ORDER BY ${SORTS[f.sort]} ${f.order}, p.id ${f.order}
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  req.ctx.auditResource = 'tb_products';
  req.ctx.auditDescription = `Consulta de catálogo: ${rows.length} de ${total} productos (página ${f.page})`;
  res.json({ data: rows, meta: pageMeta(f, total) });
});

productsRouter.get('/:id', async (req, res) => {
  const { id } = validate(z.object({ id: z.coerce.number().int().positive() }), req.params);
  const { rows } = await query(
    `SELECT ${PUBLIC_FIELDS},
            COALESCE((SELECT json_agg(json_build_object('id', c.id, 'name', c.name))
                        FROM tbd_products_categories pc JOIN tbc_categories c ON c.id = pc.category_id
                       WHERE pc.product_id = p.id AND pc.status), '[]') AS categories
       FROM tb_products p WHERE p.id = $1 AND p.status = true`,
    [id],
  );
  req.ctx.auditResource = 'tb_products';
  req.ctx.auditRecordId = String(id);
  if (!rows[0]) throw notFound('Producto no encontrado');
  res.json(rows[0]);
});
