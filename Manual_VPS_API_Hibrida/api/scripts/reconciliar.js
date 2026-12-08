/**
 * Reconciliación SQL–NoSQL.
 *   npm run reconciliar            -> solo REVISA y muestra el informe (no cambia nada)
 *   npm run reconciliar -- --aplicar -> marca huérfanos (quarantine), oculta duplicados y crea seguimientos pendientes
 * El informe también se guarda en ../docs/evidencias/reconciliacion_<fecha>.json
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { pool } from '../src/db/pg.js';
import { mongoClient } from '../src/db/mongo.js';
import { auditOrphans } from '../src/services/reconcile.js';

const apply = process.argv.includes('--aplicar');
try {
  const report = await auditOrphans({ apply });
  console.log(`\nRECONCILIACIÓN SQL–NoSQL (${apply ? 'APLICADA' : 'solo revisión'}) · ${report.fecha}\n`);
  for (const [name, r] of Object.entries(report.colecciones)) {
    console.log(`${name}: ${r.revisados} documentos revisados, ${r.huerfanos} huérfanos`);
    r.detalle.forEach((d) => console.log(`   - ${d.id}: ${d.motivo}`));
  }
  console.log(`Reseñas duplicadas: ${report.resenas_duplicadas.grupos} grupo(s); ${report.resenas_duplicadas.ocultadas.length} a ocultar`);
  console.log('Seguimientos pendientes:', JSON.stringify(report.seguimientos_pendientes));
  const e = report.estados_distintos_sql;
  console.log(`Seguimientos con estado distinto al de PostgreSQL: ${e.diferencias.length} de ${e.revisados}`);
  e.diferencias.forEach((d) => console.log(`   - ${d.id}: pedido ${d.pedido}, envío ${d.envio}: MongoDB=${d.mongo}, SQL=${d.sql} → ${d.corregir_a}`));
  const dir = new URL('../../docs/evidencias/', import.meta.url);
  await mkdir(dir, { recursive: true });
  const file = new URL(`reconciliacion_${apply ? 'aplicada' : 'revision'}_${report.fecha.slice(0, 19).replace(/[:T]/g, '-')}.json`, dir);
  await writeFile(file, JSON.stringify(report, null, 2));
  console.log(`\nInforme guardado en ${decodeURIComponent(file.pathname)}`);
} finally {
  await pool.end();
  await mongoClient.close();
}
