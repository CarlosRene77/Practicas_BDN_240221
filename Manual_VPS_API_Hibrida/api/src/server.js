import { app } from './app.js';
import { config } from './config.js';
import { pool } from './db/pg.js';
import { mongoClient, connectMongo } from './db/mongo.js';
import { reconcileTick } from './services/reconcile.js';

connectMongo();
const server = app.listen(config.port, () => {
  console.log(`API escuchando en el puerto ${config.port}`);
  console.log(`Swagger UI: ${config.publicBaseUrl}/docs`);
});

// Reconciliación periódica: bitácora pendiente y seguimientos que quedaron sin crear
const timer = setInterval(reconcileTick, config.reconcileIntervalMs);
setTimeout(reconcileTick, 5000);

// Apagado ordenado (docker stop / Ctrl+C)
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log(`Recibido ${signal}, cerrando...`);
    clearInterval(timer);
    server.close(() => Promise.allSettled([pool.end(), mongoClient.close()]).finally(() => process.exit(0)));
  });
}
