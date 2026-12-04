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
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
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

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <linearGradient id="devsync-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1E293B" />
      <stop offset="100%" stop-color="#090D16" />
    </linearGradient>
    <linearGradient id="devsync-accent" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38BDF8" />
      <stop offset="100%" stop-color="#6366F1" />
    </linearGradient>
  </defs>
  <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#devsync-bg)" stroke="url(#devsync-accent)" stroke-width="3" />
  <path d="M17 24 H43 L36 17 M43 24 L36 31" fill="none" stroke="#F8FAFC" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M47 40 H21 L28 33 M21 40 L28 47" fill="none" stroke="url(#devsync-accent)" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

const FAVICON_ICO = Buffer.from(
  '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',
  'base64',
);

app.get('/favicon.svg', async (_req, reply) => {
  return reply
    .header('Content-Type', 'image/svg+xml; charset=utf-8')
    .header('Cache-Control', 'public, max-age=86400')
    .send(FAVICON_SVG);
});

app.get('/favicon.ico', async (_req, reply) => {
  return reply
    .header('Content-Type', 'image/x-icon')
    .header('Cache-Control', 'public, max-age=86400')
    .send(FAVICON_ICO);
});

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
