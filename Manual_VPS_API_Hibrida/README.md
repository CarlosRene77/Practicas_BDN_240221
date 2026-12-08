# Manual_VPS_API_Hibrida · Unidad 3

API REST híbrida (PostgreSQL + MongoDB) para el E-Commerce, desplegada en el VPS del equipo con Docker Compose y documentada con Swagger UI. El servicio GraphQL de la Unidad 2 se conserva.

## Estructura

| Carpeta | Contenido | Estado |
|---|---|---|
| `sql/` | Migración MySQL → PostgreSQL (`db_ecommerce`, 26 tablas), auditoría, vistas y roles | Listo, falta ejecutar en el VPS |
| `scripts/` | Diagnóstico del VPS y convertidor de datos MySQL | Listo |
| `api/` | Código de la API REST (Dockerfile, código, dependencias) | Pendiente |
| `mongodb/` | Schemas, índices, vistas y `col_logs` | Pendiente |
| `graphql/` | Ajustes al servicio existente | Pendiente |
| `docs/` | OpenAPI, MR, Schemas, diccionarios, arquitectura, matriz de cobertura | Pendiente |
| `tests/` | Casos de prueba, peticiones y resultados | Pendiente |

## URLs de prueba

| Servicio | URL |
|---|---|
| Swagger UI | (pendiente) |
| API REST | (pendiente) |
| GraphQL | (pendiente) |

Las credenciales de prueba se comparten por un canal privado, nunca en este repositorio.
