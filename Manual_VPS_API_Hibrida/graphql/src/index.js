import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default';
import typeDefs from './typeDefs.js';
import resolvers from './resolvers.js';
import { mongo, pool, buildContext, logGraphql } from './context.js';

// Si MongoDB no está disponible al arrancar, el servicio inicia igual y se reconecta después
mongo.connect().then(() => console.log('Conectado a MongoDB')).catch((e) => console.warn('MongoDB no disponible al iniciar:', e.message));

// Los errores que no son de permisos (ya registrados como DENIED) se registran como ERROR en col_logs
const auditErrors = {
  async requestDidStart() {
    return {
      async didEncounterErrors({ contextValue, errors, operationName, request }) {
        if (!contextValue?.requestId) return;
        const relevant = errors.filter((e) => !['FORBIDDEN', 'UNAUTHENTICATED'].includes(e.extensions?.code));
        if (!relevant.length) return;
        const isMutation = /^\s*mutation/.test(request.query ?? '');
        await logGraphql(contextValue, {
          operation: isMutation ? 'OTHER' : 'READ', outcome: 'ERROR', kind: isMutation ? 'mutation' : 'query',
          name: operationName ?? relevant[0].path?.[0] ?? 'operación',
          description: relevant.map((e) => `${e.extensions?.code ?? 'ERROR'}: ${e.message}`).join(' | ').slice(0, 500),
        });
      },
    };
  },
};

const server = new ApolloServer({
  typeDefs,
  resolvers,
  introspection: true, // el docente puede explorar el esquema desde el cliente
  plugins: [ApolloServerPluginLandingPageLocalDefault({ embed: true, footer: false }), auditErrors],
  formatError: (formatted, error) => {
    // No se exponen trazas internas
    const { extensions = {} } = formatted;
    const known = ['BAD_USER_INPUT', 'NOT_FOUND', 'CONFLICT', 'FORBIDDEN', 'UNAUTHENTICATED', 'GRAPHQL_VALIDATION_FAILED', 'GRAPHQL_PARSE_FAILED', 'BAD_REQUEST'];
    if (known.includes(extensions.code)) return { message: formatted.message, path: formatted.path, extensions: { code: extensions.code } };
    console.error('[graphql]', error);
    const unavailable = /MongoServerSelectionError|ECONNREFUSED|Topology/.test(String(error?.originalError?.name ?? error?.message));
    return { message: unavailable ? 'Base de datos no disponible' : 'Error interno', path: formatted.path,
      extensions: { code: unavailable ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_SERVER_ERROR' } };
  },
});

const { url } = await startStandaloneServer(server, {
  listen: { port: Number(process.env.PORT || 4000), host: '0.0.0.0' },
  context: buildContext,
});
console.log(`GraphQL listo en ${url}`);

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => { await server.stop(); await Promise.allSettled([mongo.close(), pool.end()]); process.exit(0); });
}
