# Casos de prueba, peticiones y resultados · Unidad 3

Todas las pruebas se ejecutaron **contra el VPS** (https://peiutxj.tech), no en local:

- **Swagger UI** (https://peiutxj.tech/docs/) para los casos REST, con capturas en `docs/evidencias/`.
- **Apollo Sandbox / cliente GraphQL** (https://peiutxj.tech/graphql) para los casos GQL.
- **Script automático** `api/scripts/pruebas.js` (69 peticiones reales) → resultados en `tests/resultados/`.

En las capturas se ocultaron el JWT y las contraseñas. Las credenciales de prueba (una cuenta por rol, y dos del mismo rol
para probar recursos ajenos: seller1/seller2 y buyer1/buyer2) se comparten con el docente por canal privado; **no están en el repositorio**.

## Cómo volver a ejecutar las pruebas automáticas

```bash
cd Manual_VPS_API_Hibrida/api
npm ci
cp .env.example .env        # y escribir las contraseñas de las cuentas de prueba (TEST_USERS_PASSWORD) — nunca se sube
npm run pruebas             # BASE_URL por defecto: https://peiutxj.tech
```

El script crea registros de prueba identificables (pedido, pago, reembolso, domicilio, simulación pequeña), no borra datos
de otras pruebas y escribe `docs/evidencias/pruebas_<fecha>.md` y `.json` con el código esperado y el obtenido de cada caso.

## Contenido

| Archivo | Qué es |
|---|---|
| `resultados/pruebas_2026-12-09T06-45-05.md` | Informe legible: 69 de 69 pruebas correctas (caso, actor, método, ruta, esperado, obtenido, tiempo). |
| `resultados/pruebas_2026-12-09T06-45-05.json` | Las mismas pruebas con el detalle de cada respuesta (sin tokens). |
| `../api/scripts/pruebas.js` | Las peticiones de las pruebas automáticas. |
| `../docs/evidencias/` | Capturas de Swagger, GraphQL, terminal y VPS de cada caso. |

## Matriz: caso de la guía → evidencia

| ID guía | Caso | Resultado esperado | Evidencia (docs/evidencias) | Prueba automática |
|---|---|---|---|---|
| AU-01 | Login válido con las identidades autenticadas | 200, JWT con el rol real | E2-01, E2-04, E2-05, E2-06 | AU-01 (8 cuentas) |
| AU-02 | Contraseña inválida | 401, evento sin secretos | E2-08 | AU-02 |
| AU-03 | Sin JWT / JWT adulterado | 401, sin cambios | E2-09, E7-10 | AU-03, AU-04, GQL-04 |
| AU-04 | Visitante consulta catálogo | 200, campos públicos | E2-07 | SQL-01 |
| AU-05 | common intenta cambiar su rol | 403 | E3-01 | AU-05 |
| AU-06 | seller edita producto de otro seller | 403 | E3-03 | AU-06 |
| AU-07 | support consulta y luego intenta escribir | 200 / 403 | E3-09, E3-10 | AU-07, AU-07b |
| AU-08 | admin/superadmin y sus límites | admin no crea superadmin (403) | E3-11, E3-12 | AU-08 |
| SQL-01 | admin crea usuario | 201, hash bcrypt | E3-12 | — |
| SQL-02 | Correo duplicado | 409 | E3-13 | SQL-02 |
| SQL-03 | admin consulta usuarios con filtros | 200 paginado | E3-14 | AU-07 |
| SQL-04 | common actualiza su perfil | 200 | E3-02 | — |
| SQL-05 | admin da de baja un usuario | 200, baja lógica | E3-15 | — |
| SQL-06 | seller crea producto | 201 | E3-04 | SQL-06 |
| SQL-07 | Visitante consulta productos | 200, filtros y paginación | E2-07 | SQL-01 |
| SQL-08 | seller actualiza precio/existencia | 200 | E3-05 | SQL-08 |
| SQL-09 | Precio inválido | 422, sin alta | E3-06 | SQL-09 |
| SQL-10 | Baja de producto | 200; el público ya no lo ve (404) | E3-07, E3-08 | SQL-10, SQL-10b |
| NS-01 | Crear domicilio | 201, usuario SQL existente | E5-03 | NS-01 |
| NS-02 | Consultar domicilios propios | 200; ajeno 404 | E5-04 | NS-02, NS-02b |
| NS-03 | Editar domicilio | 200, antes/después | E5-05 | NS-03 |
| NS-04 | Baja de domicilio | 200, baja lógica | E5-21 | NS-04 |
| NS-05 | Crear reseña | 201; segunda reseña 409 | E5-15, E5-16 | — |
| NS-06 | Consultar reseñas | 200 paginado | E5-17 | NS-06 |
| NS-07 | Editar reseña propia | 200 | E5-18 | — |
| NS-08 | Baja de reseña | 200, baja lógica | E5-20 | — |
| NS-09 | Crear seguimiento | 201; duplicado 409 | E6-10, E6-10b | — |
| NS-10 | Consultar seguimiento | 200, historial ordenado | E5-10 | NS-10 |
| NS-11 | Registrar evento | 200; seller ajeno 404 | E5-12, E5-13 | — |
| NS-12 | Baja de seguimiento | 405, historial protegido | E5-14 | NS-12 |
| INT-01 | Perfil SQL + domicilios | 200 | E5-06 | INT-01 |
| INT-02 | Producto SQL + reseñas | 200, promedio y conteo | E5-19 | INT-02 |
| INT-03 | Pedido híbrido | 201, mismo request_id; reintento 200 sin duplicar | E5-08, E5-09, E5-11 | INT-03, INT-03b, INT-04 |
| INT-04 | ID SQL inexistente | 404, sin documento huérfano | E5-07, E4-02 a E4-04 | — |
| INT-05 | Fallo controlado de MongoDB y recuperación | 503/202 explícitos; recuperación sin duplicados | E6-01 a E6-12, 04_reconciliacion_limpia | — |
| GQL-01 | Query con filtro, paginación, agregación y vistas | Coherente con MongoDB | E7-02, E7-03 | GQL-01, GQL-01b |
| GQL-02 | Mutation autorizada y denegada | Persistencia, auditoría y error GraphQL | E7-04, E7-05, E7-07, E7-08, E7-09, E7-06 (lectura cruzada REST) | GQL-02, GQL-03 |
| SIM-01 | Simular usuarios, productos y catálogos | Conteos reales | E9-01 a E9-04 | SIM-01, SIM-03 |
| SIM-02 | Simular pedidos y detalles | Importes y relaciones coherentes | E9-04, E9-05 | SIM-04 |
| SIM-03 | Simular las tres colecciones | Referencias SQL válidas | E9-05 | SIM-05 |
| SIM-04 | Simulación coordinada | Volumen, tiempos y resultados | E9-02 a E9-06 | SIM-03, SIM-04 |
| SIM-05 | Cantidad inválida / rol no autorizado | 422 / 403 | E9-07, E9-08 | SIM-02 |
| LOG-01 | Bitácora SQL por actor y fecha | Eventos coincidentes | E8-01 | LOG-03 |
| LOG-02 | Bitácora NoSQL por operación y rol | Eventos coincidentes | E8-02 | — |
| LOG-03 | READ, CREATE, UPDATE, DELETE | Automáticos, antes/después | E8-03, E8-09 | LOG-02 |
| LOG-04 | Login fallido y acceso denegado | Trazables sin secretos | E8-05 | LOG-03 |
| LOG-05 | Correlación de escritura híbrida | Mismo request_id en ambos motores | E8-04 | LOG-01 |
| LOG-06 | Error/fallo parcial y acceso restringido | Registrado; buyer 403; support sin before/after | E8-07, E8-08, E6-04 | LOG-05, LOG-06 |
| VAL-01 | JSON inválido o campos no permitidos | 400 / 422 | E3-06 | VAL-01, VAL-01b |
| VAL-02 | ID inexistente y paginación inválida | 404 y 422 | E3-08 | VAL-02, VAL-02b |
| VPS-01 | Swagger por HTTPS desde red externa | Respuesta real | E11-02 | VPS-01 a VPS-04 |
| VPS-02 | Reiniciar/recrear sin borrar volúmenes | Datos conservados | E11-05 | — |
| VPS-03 | Health, GraphQL y administradores web | Disponibles y protegidos | E11-03, E6-09 | VPS-01 |
| Extra | Lista de deseos, carrito, métodos de pago, pagos y reembolsos | Según matriz | E10-01 a E10-09 | PAY-01 a PAY-08 |
| Extra | Migración y actualización de MongoDB | Estructuras y datos conservados | E1-01a, E1-01b, E4-01, E4-05, paso4_migracion_vps.txt | — |
