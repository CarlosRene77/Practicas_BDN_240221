import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { config } from './config.js';
import { requestContext } from './middleware/requestContext.js';
import { apiAudit } from './middleware/apiAudit.js';
import { authenticate } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './utils/httpError.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { productsRouter } from './routes/products.js';
import { usersRouter } from './routes/users.js';
import { categoriesRouter } from './routes/categories.js';
import { addressesRouter } from './routes/addresses.js';
import { reviewsRouter } from './routes/reviews.js';
import { trackingRouter } from './routes/tracking.js';
import { ordersRouter } from './routes/orders.js';
import { logsRouter } from './routes/logs.js';
import { simulationRouter } from './routes/simulation.js';
import { accountRouter } from './routes/account.js';
import { paymentTypesRouter, orderPaymentsRouter, paymentsRouter, refundsRouter } from './routes/payments.js';

const openapi = parse(readFileSync(new URL('./docs/openapi.yaml', import.meta.url), 'utf8'));
openapi.servers = [{ url: config.publicBaseUrl, description: 'Servidor actual' }];

export const app = express();
app.set('trust proxy', config.trustProxy);
app.disable('x-powered-by');

app.use(helmet({ contentSecurityPolicy: false })); // Swagger UI necesita sus scripts
app.use(cors());
app.use(requestContext);
// La bitácora de solicitudes va ANTES del lector de JSON para registrar también el JSON mal formado
app.use('/api/v1', apiAudit);
app.use(express.json({ limit: '1mb' }));

// Documentación
app.get('/openapi.json', (req, res) => res.json(openapi));
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi, {
  customSiteTitle: 'API E-Commerce híbrida · UTXJ',
  swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
}));

// Salud (fuera de /api/v1 y sin bitácora para no llenarla con los healthchecks)
app.use(healthRouter);

// API versionada: todo lo de aquí se audita
const v1 = express.Router();
v1.use(authenticate);
v1.use('/auth', authRouter);
v1.use('/users/:uid/addresses', addressesRouter);
v1.use('/users', usersRouter);
v1.use('/products/:pid/reviews', reviewsRouter);
v1.use('/products', productsRouter);
v1.use('/categories', categoriesRouter);
v1.use('/orders/:oid/tracking', trackingRouter);
v1.use('/orders/:oid/payments', orderPaymentsRouter);
v1.use('/orders', ordersRouter);
v1.use('/logs', logsRouter);
v1.use('/simulation', simulationRouter);
v1.use('/me', accountRouter);
v1.use('/payment-method-types', paymentTypesRouter);
v1.use('/payments', paymentsRouter);
v1.use('/refunds', refundsRouter);
v1.use(() => { throw notFound('Ruta no encontrada'); });
app.use('/api/v1', v1);

app.get('/', (req, res) => res.redirect('/docs'));
app.use((req, res) => res.status(404).json({ error: 'NOT_FOUND', message: 'Ruta no encontrada', request_id: req.ctx.requestId }));
app.use(errorHandler);
