// Configuración leída de variables de entorno (.env en local, env_file en Docker).
function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name} (revisa tu .env)`);
  return value;
}

export const config = {
  port: Number(process.env.PORT || 3000),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`,
  trustProxy: process.env.TRUST_PROXY || 'loopback, linklocal, uniquelocal',
  pg: {
    host: required('PGHOST'),
    port: Number(process.env.PGPORT || 5432),
    user: required('PGUSER'),
    password: required('PGPASSWORD'),
    database: required('PGDATABASE'),
    max: Number(process.env.PG_POOL_MAX || 10),
  },
  jwt: {
    secret: required('JWT_SECRET'),
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  },
  pagination: { defaultLimit: 20, maxLimit: 100 },
};
