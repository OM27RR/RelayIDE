import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getRequestUser } from '../utils/auth.js';
import {
  generateAiReply,
  generateInlineCompletion,
  getAiConfigStatus,
} from '../services/ai.js';

const aiChatSchema = z.object({
  mode: z.enum(['chat', 'explain', 'fix', 'refactor', 'tests']).default('chat'),
  prompt: z.string().trim().min(1, 'Prompt is required.').max(6000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(12000),
      }),
    )
    .max(20)
    .optional(),
  context: z
    .object({
      projectId: z.string().max(120).optional(),
      filePath: z.string().max(300).optional(),
      language: z.string().max(60).optional(),
      fileContent: z.string().max(100000).optional(),
      selectedCode: z.string().max(30000).optional(),
      lastError: z.string().max(20000).optional(),
    })
    .optional(),
});

const aiCompleteSchema = z.object({
  filePath: z.string().max(300).optional(),
  language: z.string().max(60).optional(),
  prefix: z.string().max(60000),
  suffix: z.string().max(20000).default(''),
  lastError: z.string().max(10000).optional(),
});

export async function registerAiRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/ai/status', async (_req, reply) => {
    const status = getAiConfigStatus();
    return reply.send({
      configured: status.configured,
      provider: 'openai',
      model: status.model,
    });
  });

  app.post('/api/ai/chat', async (req, reply) => {
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply
        .status(401)
        .send({ error: 'Please sign in to use the AI coding assistant.' });
    }

    const parsed = aiChatSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid AI request.',
      });
    }

    try {
      const result = await generateAiReply(parsed.data);
      return reply.send(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to reach AI service.';
      const statusCode = message.includes('not configured') ? 503 : 502;
      return reply.status(statusCode).send({ error: message });
    }
  });

  app.post('/api/ai/complete', async (req, reply) => {
    const authUser = getRequestUser(req);
    if (!authUser) {
      return reply
        .status(401)
        .send({ error: 'Please sign in to use inline AI suggestions.' });
    }

    const parsed = aiCompleteSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid completion payload.' });
    }

    try {
      const result = await generateInlineCompletion(parsed.data);
      return reply.send(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to generate suggestion.';
      const statusCode = message.includes('not configured') ? 503 : 502;
      return reply.status(statusCode).send({ error: message });
    }
  });
}
