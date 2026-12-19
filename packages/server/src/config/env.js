import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

export const config = {
  mongoUri: process.env.MONGODB_URI || 'mongodb://localhost:27017/tmf',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3000',
  sandboxMode: process.env.SANDBOX_MODE === 'true',
  enableAsyncInfra: process.env.ENABLE_ASYNC_INFRA === 'true',
  orderProcessDelayMs: parseInt(process.env.ORDER_PROCESS_DELAY_MS || '250', 10),
  authSecret: process.env.AUTH_SECRET || 'tmf-dev-secret-change-in-production',
};
