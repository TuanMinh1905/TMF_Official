import dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });

import express from 'express';
import cors from 'cors';
import { config } from './config/env.js';
import { connectDB } from './config/db.js';
import { isSandbox, sandboxMiddleware } from './config/sandbox.js';
import { setupGracefulShutdown } from './config/shutdown.js';
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import cartRoutes from './routes/cartRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import statsRoutes from './routes/statsRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';
import requestLogger from './middleware/requestLogger.js';
import rateLimiter from './middleware/rateLimiter.js';

const app = express();

let cronStatusGetters = null;

app.use(cors({ origin: config.clientUrl }));
app.use(express.json());
app.use(requestLogger);
app.use(rateLimiter);
app.use(sandboxMiddleware);

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    message: 'TMF API hoat dong',
    mode: config.enableAsyncInfra ? 'async-infra' : 'baseline-v1',
    sandbox: isSandbox,
    crons: cronStatusGetters
      ? {
          outboxProcessor: cronStatusGetters.getOutboxProcessorStatus(),
          abandonedCart: cronStatusGetters.getAbandonedCartCronStatus(),
          dailyReport: cronStatusGetters.getDailyReportCronStatus(),
        }
      : null,
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/stats', statsRoutes);

app.use(errorHandler);

async function startServer() {
  await connectDB();

  let cronIntervals = [];
  let redisConn = null;

  if (config.enableAsyncInfra) {
    const [{ redisConnection }, outboxMod, cartCronMod, reportCronMod] = await Promise.all([
      import('./config/redis.js'),
      import('./crons/outboxProcessor.js'),
      import('./crons/abandonedCartCron.js'),
      import('./crons/dailyReportCron.js'),
      import('./workers/orderWorker.js'),
      import('./workers/emailWorker.js'),
      import('./workers/reportWorker.js'),
    ]);

    redisConn = redisConnection;
    cronStatusGetters = {
      getOutboxProcessorStatus: outboxMod.getOutboxProcessorStatus,
      getAbandonedCartCronStatus: cartCronMod.getAbandonedCartCronStatus,
      getDailyReportCronStatus: reportCronMod.getDailyReportCronStatus,
    };

    cronIntervals = [
      outboxMod.startOutboxProcessor(),
      cartCronMod.startAbandonedCartCron(),
      reportCronMod.startDailyReportCron(),
    ];
  }

  const server = app.listen(config.port, () => {
    console.log(`TMF Server chay tai port ${config.port}`);
    if (config.enableAsyncInfra) {
      console.log('[Mode] Async Infra (Redis + BullMQ Workers + Crons dang chay)');
    } else {
      console.log('[Mode] Baseline V1 (xu ly dong bo trong API, chi can MongoDB)');
    }
    if (isSandbox) {
      console.log('[Sandbox] Che do Sandbox dang bat (chi cho phep GET)');
    }
  });

  setupGracefulShutdown(server, cronIntervals, redisConn);
}

startServer().catch((err) => {
  console.error('Khong the khoi dong TMF Server:', err.message);
  process.exit(1);
});
