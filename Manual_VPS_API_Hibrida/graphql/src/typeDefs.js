// Esquema GraphQL. Se conservan las consultas y mutaciones de la Unidad 2
// (mismos nombres y argumentos) y se agregan las de la Unidad 3.
export default `#graphql
  type Review {
    _id: ID
    product_id: Int
    user_id: Int
    seller_id: Int
    rating: Int
    title: String
    comment: String
    verified_purchase: Boolean
    status: String
    created_at: String
    updated_at: String
  }

  type Address {
    _id: ID
    user_id: Int
    label: String
    street: String
    ext_number: String
    neighborhood: String
    city: String
    state: String
    zip: String
    country: String
    is_default: Boolean
  }

  type ReviewPage {
    total: Int
    page: Int
    pageSize: Int
    items: [Review]
  }

  "Resumen calculado con agregación ($group) sobre col_products_reviews"
  type ProductRating {
    product_id: Int
    count: Int
    average: Float
    distribution: [RatingCount]
  }
  type RatingCount { rating: Int, total: Int }

  "Resultado de la vista vw_seller_reviews (Unidad 2)"
  type SellerReviewStats { seller_id: Int, total: Int, promedio: Float }

  type Me { id: Int, role: String }

  type Query {
    "Quién hace la petición según el JWT (not_registered si no hay token)"
    me: Me

    "Unidad 2 · reseñas publicadas de un producto, con calificación mínima"
    reviewsByProduct(product_id: Int!, minRating: Int): [Review]

    "Unidad 2 · reseñas publicadas paginadas (pageSize máximo 50)"
    reviewsPaginated(product_id: Int!, page: Int!, pageSize: Int!): ReviewPage

    "Unidad 2 · todas las reseñas (solo admin, superadmin, support)"
    allReviews(page: Int = 1, pageSize: Int = 20): ReviewPage

    "Unidad 2 · domicilios activos de un usuario (el propio usuario, admin, superadmin, support)"
    userAddresses(user_id: Int!): [Address]

    "Agregación: promedio y distribución de calificaciones de un producto"
    productRating(product_id: Int!): ProductRating

    "Vista vw_public_reviews (reseñas de 4 y 5 estrellas)"
    publicReviews(product_id: Int!, limit: Int = 10): [Review]

    "Vista vw_seller_reviews (promedio por vendedor)"
    sellerReviewStats(seller_id: Int): [SellerReviewStats]
  }

  type Mutation {
    "Roles buyer o common. El autor es el usuario del JWT; user_id se conserva por compatibilidad y debe coincidir."
    createReview(
      product_id: Int!
      user_id: Int
      seller_id: Int
      rating: Int!
      comment: String!
      title: String
    ): Review

    "Solo el autor"
    updateReview(id: ID!, rating: Int, comment: String, title: String): Review

    "Moderación: admin, superadmin, support (status: published | hidden)"
    moderateReview(id: ID!, status: String!, note: String!): Review

    "Baja lógica (status = deleted): autor, admin o superadmin"
    deleteReview(id: ID!): Boolean
  }
`;
