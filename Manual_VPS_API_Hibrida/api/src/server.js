import { app } from './app.js';
import { config } from './config.js';
import { pool } from './db/pg.js';

const server = app.listen(config.port, () => {
  console.log(`API escuchando en el puerto ${config.port}`);
  console.log(`Swagger UI: ${config.publicBaseUrl}/docs`);
});

// Apagado ordenado (docker stop / Ctrl+C)
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log(`Recibido ${signal}, cerrando...`);
    server.close(() => pool.end().finally(() => process.exit(0)));
  });
}
