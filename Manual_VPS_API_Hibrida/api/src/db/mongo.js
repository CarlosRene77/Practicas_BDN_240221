import { MongoClient, ObjectId } from 'mongodb';
import { config } from '../config.js';
import { HttpError } from '../utils/httpError.js';

// serverSelectionTimeoutMS corto: si MongoDB se cae, la API responde 503 en ~3 s
export const mongoClient = new MongoClient(config.mongo.url, {
  serverSelectionTimeoutMS: 3000,
  connectTimeoutMS: 3000,
  maxPoolSize: 10,
  appName: 'api-ecommerce-u3',
});
export const mdb = mongoClient.db(config.mongo.db);

// Si la conexión inicial falla (MongoDB caído), el driver cierra el cliente.
// connectMongo() vuelve a abrirlo; se llama al arrancar y cada vez que se detecta
// que está cerrado, para que la API se recupere sola cuando MongoDB regresa.
let connecting = null;
export function connectMongo() {
  if (!connecting) {
    connecting = mongoClient.connect()
      .then(() => console.log('[mongo] conectado'))
      .catch((err) => console.warn('[mongo] sin conexión:', err.message))
      .finally(() => { connecting = null; });
  }
  return connecting;
}

export const col = {
  addresses: () => mdb.collection('col_users_adress'),
  reviews: () => mdb.collection('col_products_reviews'),
  tracking: () => mdb.collection('col_shipment_tracking'),
  logs: () => mdb.collection('col_logs'),
};

/** Documentos marcados como huérfanos por la reconciliación no se muestran. */
export const notQuarantined = { quarantine: { $exists: false } };

export function isMongoUnavailable(err) {
  if (['MongoTopologyClosedError', 'MongoNotConnectedError'].includes(err?.name)) connectMongo();
  return ['MongoServerSelectionError', 'MongoNetworkError', 'MongoNetworkTimeoutError', 'MongoTopologyClosedError',
    'MongoNotConnectedError', 'PoolClearedError'].includes(err?.name);
}

export function mongoUnavailable() {
  return new HttpError(503, 'DEPENDENCY_UNAVAILABLE', 'MongoDB no está disponible en este momento');
}

/** Convierte un id de la ruta a ObjectId o lanza 422 si el formato no es válido. */
export function toObjectId(id, field = 'id') {
  if (!ObjectId.isValid(id) || String(new ObjectId(id)) !== String(id).toLowerCase()) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Identificador de MongoDB inválido', [{ field, message: 'Debe ser un ObjectId de 24 caracteres hexadecimales' }]);
  }
  return new ObjectId(id);
}

/** Documento -> JSON de la API (_id como texto, sin campos internos). */
export function toApi(doc) {
  if (!doc) return doc;
  const { _id, quarantine, ...rest } = doc;
  return { id: String(_id), ...rest };
}

export async function pingMongo() {
  const start = Date.now();
  await mdb.command({ ping: 1 });
  return Date.now() - start;
}
