# API REST · E-Commerce híbrido

Node.js 24 + Express 5 · PostgreSQL (`pg`) · JWT · Swagger UI.

## Correr en tu computadora

1. **Abrir el túnel SSH** (una terminal aparte, se queda abierta mientras trabajas):
   ```
   ssh -N -L 15432:127.0.0.1:5432 carlos@peiutxj.tech
   ```
   Así tu `localhost:15432` llega al PostgreSQL del VPS sin abrir puertos a Internet.
2. **Instalar dependencias** (solo la primera vez): `npm install`
3. **Crear tu `.env`**: copia `.env.example` como `.env` y llena los valores.
   Si un valor lleva `#`, ponlo entre comillas: `PGPASSWORD="abc#123"`.
4. **Arrancar**: `npm run dev` → abre http://localhost:3000/docs

## Usuarios de prueba

`npm run usuarios:prueba` crea o actualiza: superadmin1, admin1, seller1, seller2,
buyer1, buyer2, support1 y common1 (`<nick>@ecommerce.test`), todos con la contraseña
de `TEST_USERS_PASSWORD`. seller1 y seller2 reciben 15 productos propios cada uno.

## Estructura

| Ruta | Qué hay |
|---|---|
| `src/server.js` | Arranque del servidor |
| `src/app.js` | Express, Swagger y montaje de rutas |
| `src/config.js` | Variables de entorno |
| `src/db/pg.js` | Pool de PostgreSQL y `withAuditTx` (transacción con contexto de auditoría) |
| `src/middleware/` | request_id, bitácora de solicitudes, JWT/RBAC, manejo de errores |
| `src/routes/` | Endpoints por recurso |
| `src/docs/openapi.yaml` | Contrato OpenAPI que muestra Swagger |
| `scripts/` | Utilidades (usuarios de prueba) |
