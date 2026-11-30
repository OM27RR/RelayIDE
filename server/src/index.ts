import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import Fastify from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import type { HealthResponse } from '@devsync/shared';
import { startYjsServer } from './collab/yjsServer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const PORT = Number(process.env.PORT || 4000);
const YJS_WS_PORT = Number(process.env.YJS_WS_PORT || 4001);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

const app = Fastify({
  logger: true,
});

await app.register(cors, {
  origin: CLIENT_ORIGIN,
  credentials: true,
});

await app.register(cookie);

app.get('/api/health', async (): Promise<HealthResponse> => {
  return {
    status: 'ok',
    service: 'devsync-server',
    timestamp: new Date().toISOString(),
  };
});

const start = async () => {
  try {
    startYjsServer(YJS_WS_PORT);
    await app.listen({ port: PORT, host: '0.0.0.0' });
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();
