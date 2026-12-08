import { z } from 'zod';
import { config } from '../config.js';

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(config.pagination.maxLimit).default(config.pagination.defaultLimit),
});

export function pageMeta({ page, limit }, total) {
  return { page, limit, total, total_pages: Math.ceil(total / limit) };
}
