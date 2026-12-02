import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import type { HealthResponse } from '@devsync/shared';
import { attachTerminalServer } from './collab/terminalServer.js';
import { attachVoiceServer } from './collab/voiceServer.js';
import { attachYjsServer } from './collab/yjsServer.js';
import { connectDatabase, isDatabaseConnected } from './db/connect.js';
import { registerAiRoutes } from './routes/ai.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerExecuteRoutes } from './routes/execute.js';
import { registerProjectRoutes } from './routes/projects.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const PORT = Number(process.env.PORT || 4000);
const RAW_CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const ALLOWED_ORIGINS = RAW_CLIENT_ORIGIN.split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const app = Fastify({
  logger: true,
});

await app.register(cors, {
  origin: (origin, cb) => {
    if (!origin) {
      cb(null, true);
      return;
    }
    const normalized = origin.replace(/\/+$/, '');
    if (
      ALLOWED_ORIGINS.includes('*') ||
      ALLOWED_ORIGINS.includes(normalized) ||
      normalized.endsWith('.vercel.app')
    ) {
      cb(null, true);
      return;
    }
    cb(new Error('Origin not allowed by CORS'), false);
  },
  credentials: true,
});

await app.register(cookie);

await connectDatabase();
await registerAiRoutes(app);
await registerAuthRoutes(app);
await registerProjectRoutes(app);
await registerExecuteRoutes(app);

attachYjsServer(app.server);
attachTerminalServer(app.server);
attachVoiceServer(app.server);

app.get('/', async (): Promise<HealthResponse> => {
  return {
    status: 'ok',
    service: 'devsync-server',
    timestamp: new Date().toISOString(),
    database: isDatabaseConnected() ? 'connected' : 'disconnected',
  };
});

app.get('/api/health', async (): Promise<HealthResponse> => {
  return {
    status: 'ok',
    service: 'devsync-server',
    timestamp: new Date().toISOString(),
    database: isDatabaseConnected() ? 'connected' : 'disconnected',
  };
});

const start = async () => {
  try {
    await app.listen({ port: PORT, host: '0.0.0.0' });
    app.log.info(`Yjs WebSocket server attached on /ws (port ${PORT})`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
