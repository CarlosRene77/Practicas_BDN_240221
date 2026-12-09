// Ejecuta 01_actualizar_u3.js y 02_indice_resenas.js con un "db" simulado para capturar
// los JSON Schema, los índices y las vistas, sin conectarse a MongoDB.
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
const out = { validators: {}, indexes: {}, views: {}, roles: [] };
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : any()), apply: () => any() });
const coll = (name) => ({
  getIndexes: () => [], dropIndex: () => {}, find: () => ({ toArray: () => [], forEach: () => {}, count: () => 0 }),
  createIndex: (key, opts = {}) => { (out.indexes[name] ||= []).push({ key, ...opts }); },
  countDocuments: () => 0, aggregate: () => ({ toArray: () => [], forEach: () => {}, hasNext: () => false }), updateMany: () => ({}),
});
const base = {
  runCommand: (c) => {
    if (c.collMod && c.validator) out.validators[c.collMod] = { validationLevel: c.validationLevel, validationAction: c.validationAction, schema: c.validator.$jsonSchema };
    if (c.collMod && c.viewOn) out.views[c.collMod] = { viewOn: c.viewOn, pipeline: c.pipeline };
    if (c.create && c.viewOn) out.views[c.create] = { viewOn: c.viewOn, pipeline: c.pipeline };
    if (c.createRole || c.updateRole) out.roles.push(c);
    return { ok: 1 };
  },
  getCollection: coll, getCollectionNames: () => ['col_users_adress', 'col_products_reviews', 'col_shipment_tracking', 'col_logs'],
  getRole: () => null, getUser: () => null, createRole: (r) => out.roles.push(r), updateRole: (n, r) => out.roles.push({ role: n, ...r }),
  createUser: () => {}, updateUser: () => {}, grantRolesToUser: () => {}, createView: (n, on, p) => { out.views[n] = { viewOn: on, pipeline: p }; },
  getCollectionInfos: () => [],
};
const dbx = new Proxy(base, { get: (t, k) => (k in t ? t[k] : (typeof k === 'string' ? coll(k) : undefined)) });
const ctx = { db: new Proxy({ getSiblingDB: () => dbx }, { get: (t, k) => (k in t ? t[k] : dbx[k]) }), print: () => {}, printjson: () => {}, passwordPrompt: () => 'x', quit: () => {}, console };
vm.createContext(ctx);
for (const f of ['../mongodb/01_actualizar_u3.js', '../mongodb/02_indice_resenas.js']) {
  try { vm.runInContext(readFileSync(new URL(f, import.meta.url), 'utf8'), ctx); } catch (e) { console.error(f, e.message); }
}
writeFileSync('mongo_estructura.json', JSON.stringify(out, null, 2));
console.log(Object.keys(out.validators), Object.fromEntries(Object.entries(out.indexes).map(([k, v]) => [k, v.length])), Object.keys(out.views), out.roles.length);
