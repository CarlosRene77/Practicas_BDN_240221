# Servicio GraphQL · Unidad 2 → Unidad 3

Mismo servicio de la Unidad 2 (Apollo Server 4 + MongoDB), conservando sus consultas y
mutaciones, con los ajustes que pide la Unidad 3:

| Antes (Unidad 2) | Ahora (Unidad 3) |
|---|---|
| Sin autenticación: cualquiera creaba, editaba o borraba reseñas | Mismo **JWT** que la API REST; permisos por rol |
| `createReview` aceptaba cualquier `user_id` | El autor es el usuario del token (FORBIDDEN si se intenta otro) |
| `deleteReview` borraba físicamente | Baja lógica (`status = deleted`) |
| `userAddresses` mostraba domicilios de cualquiera | Solo el propio usuario o admin/superadmin/support |
| Bitácora con `usuario: 'graphql_user'` | `col_logs` con `actor_id`, `actor_role`, `request_id`, IP, before/after, outcome |
| Conexión con la cuenta root del docente | `graphql_ecommerce` (MongoDB) y `graphql_service` (PostgreSQL, solo lectura) |
| Reseñas de productos inexistentes | Se valida en PostgreSQL que el producto exista (sin huérfanos) |

Nuevas consultas: `me`, `productRating` (agregación), `publicReviews` (vista `vw_public_reviews`),
`sellerReviewStats` (vista `vw_seller_reviews`) y la mutación `moderateReview`.

## Correr en tu computadora
1. Túnel abierto (el mismo de la API).
2. `npm install`
3. Copia `.env.example` como `.env` y llena: el **mismo** `JWT_SECRET` de la API, la contraseña de
   `graphql_service` (PostgreSQL) y la de `graphql_ecommerce` (MongoDB).
4. `npm run dev` → abre http://localhost:4000 (Apollo Sandbox).

Para autenticarte, en Sandbox abre **Headers** y agrega `Authorization: Bearer <token>`
(el token se obtiene con `POST /api/v1/auth/login` de la API REST).
