# Manual_VPS_API_Hibrida · Unidad 3

API REST híbrida (PostgreSQL + MongoDB) para el E-Commerce del **Equipo 1**, desplegada en el VPS del equipo con Docker
Compose, publicada por HTTPS y documentada con Swagger UI. El servicio GraphQL de la Unidad 2 se conserva, ahora protegido
con el mismo JWT de la API y auditado en `col_logs`.

**Optativa I: Bases de Datos en la Nube · UTXJ · Ingeniería en TI e Innovación Digital · 7.º A · Diciembre de 2026**
Docente: M.T.I. Marco Antonio Ramírez Hernández

## URLs de prueba

| Servicio | URL |
|---|---|
| Swagger UI (Authorize con Bearer JWT) | https://peiutxj.tech/docs/ |
| Contrato OpenAPI | https://peiutxj.tech/openapi.json · copia verificable en `docs/openapi.yaml` |
| API REST | https://peiutxj.tech/api/v1/ |
| GraphQL (Apollo Sandbox) | https://peiutxj.tech/graphql |
| Salud de los servicios | https://peiutxj.tech/health |
| Diccionario de datos | `docs/diccionario_datos/index.html` (abrir en el navegador) |

Credenciales de prueba: una cuenta por rol (`superadmin1`, `admin1`, `seller1`, `seller2`, `buyer1`, `buyer2`, `support1`,
`common1`, con correo `<cuenta>@ecommerce.test`); el visitante `not_registered` es cualquier petición sin JWT.
**Las contraseñas se comparten por canal privado; nunca están en este repositorio.** pgAdmin y Mongo Express no se publican
a Internet: se accede por túnel SSH con las cuentas de cada integrante.

## Estructura

| Ruta | Contenido |
|---|---|
| `Reporte_Unidad3_Equipo.pdf` | Reporte técnico (7 capítulos) |
| `docker-compose.yml` | Punto de entrada; incluye `deploy/docker-compose.yml` |
| `.env.example` | Variables de referencia, sin secretos |
| `.gitignore` | Excluye `.env`, `deploy/*.env`, `node_modules/` y la bitácora pendiente local |
| `deploy/` | `docker-compose.yml` (api_u3 y graphql_u3), `api.env.example`, `graphql.env.example`, bloques de Nginx con HTTPS y guía de despliegue |
| `api/` | API REST en Node.js 24 + Express 5: Dockerfile, código (`src/`), dependencias fijadas (`package-lock.json`) y scripts (usuarios de prueba, reconciliación, pruebas) |
| `graphql/` | Servicio GraphQL (Apollo Server 4) con JWT, auditoría y Dockerfile |
| `sql/` | Migración MySQL → PostgreSQL (`db_ecommerce`, 26 tablas), auditoría (`tb_logs`, triggers), vistas, roles y cuentas técnicas |
| `mongodb/` | Validadores JSON Schema, índices, vistas, `col_logs`, roles y usuarios técnicos |
| `scripts/` | Diagnóstico del VPS y de la Unidad 2, convertidor de datos MySQL |
| `docs/openapi.yaml` | Copia del contrato OpenAPI 3 publicado en Swagger |
| `docs/matriz_cobertura.md` | Recurso REST ↔ tablas/colecciones ↔ reglas ↔ operaciones y roles; cobertura de las 26 tablas y 4 colecciones |
| `docs/arquitectura.png` | Diagrama de arquitectura (clientes, Nginx, API, GraphQL, motores, auditoría, Docker) |
| `docs/diccionario_datos/` | Exportaciones de Archify: modelo relacional (PNG, SVG, PDF, DBML, Mermaid), Schemas NoSQL (PNG, PDF, JSON Schema), diccionario SQL y NoSQL (CSV formato Archify, XLSX, HTML) y sus scripts de generación |
| `docs/evidencias/` | Capturas de cada caso (Swagger, GraphQL, terminal, VPS) e informes |
| `tests/` | Matriz caso → evidencia y resultados de las pruebas automáticas contra el VPS |

## Desarrollo local

```bash
# Túnel a las bases del VPS (no se publican a Internet)
ssh -N -L 15432:127.0.0.1:5432 -L 27018:127.0.0.1:27017 <usuario>@peiutxj.tech

cd api
cp .env.example .env          # llenar contraseñas y JWT_SECRET (nunca se sube)
npm ci
npm run usuarios:prueba       # identidades de prueba, una por rol
node --env-file=.env src/server.js    # http://localhost:3000/docs
```

## Despliegue en el VPS

```bash
git clone -b Manual_VPS_API_Hibrida https://github.com/CarlosRene77/Practicas_BDN_240221.git u3
cd u3/Manual_VPS_API_Hibrida/deploy
cp api.env.example api.env && cp graphql.env.example graphql.env   # llenar valores
chmod 600 api.env graphql.env
sudo docker compose up -d --build
sudo docker compose ps        # api_u3 y graphql_u3 en estado healthy
```

Nginx publica `/api/`, `/docs/`, `/openapi.json` y `/health` (puerto 3000) y `/graphql` (puerto 4001) por HTTPS con
Let's Encrypt (`deploy/nginx_u3.conf`). Detalle en `deploy/README.md`.
**Nunca usar `docker compose down -v`** (borraría volúmenes); reiniciar o recrear servicios conserva los datos (caso VPS-02).

## Base de datos

- `sql/migrar_en_vps.sh` respalda PostgreSQL y MongoDB en `~/respaldos_u3` antes de cualquier cambio y se detiene si
  `db_ecommerce` ya existe: no destruye datos.
- `mongodb/01_actualizar_u3.js` y `02_indice_resenas.js` actualizan validadores, índices y vistas conservando los documentos
  y las 5 vistas de la Unidad 2.
- `npm run reconciliar` (en `api/`) revisa documentos huérfanos entre motores (modo revisión por defecto) y completa
  seguimientos pendientes sin duplicarlos.

## Pruebas

```bash
cd api
npm run pruebas               # 69 casos contra https://peiutxj.tech (necesita TEST_USERS_PASSWORD en api/.env)
```

Último resultado: **69 de 69 correctas** (9 de diciembre de 2026). Ver `tests/README.md`.

## Equipo 1

Barrios Martínez Ángel Saúl · Cázarez Márquez Luis Felipe · Esteban Luna Aylin · Morales Santos Carlos René ·
Neri Hernández Jonhy · Pérez Valenzuela Erick Uriel · Reyes Cruz Juan Pablo
