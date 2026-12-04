import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ExecutionRecord, SupportedLanguage } from '@devsync/shared';
import { isDatabaseConnected } from '../db/connect.js';
import { ExecutionModel } from '../models/Execution.js';
import { ProjectModel } from '../models/Project.js';
import { executeWithDocker } from '../services/dockerExecutor.js';
import { getRequestUser } from '../utils/auth.js';
import {
  executeWithLocalFallback,
  executeWithWandboxFallback,
} from '../services/localExecutor.js';

const JUDGE0_LANGUAGE_IDS: Record<SupportedLanguage, number> = {
  javascript: 102, // Node.js 22.08.0
  typescript: 101, // TypeScript 5.6.2
  python: 100, // Python 3.12.5
  c: 103, // C (GCC 14.1.0)
  cpp: 105, // C++ (GCC 14.1.0)
  java: 91, // Java (JDK 17.0.6)
  go: 107, // Go 1.23.5
  rust: 108, // Rust 1.85.0
};

const executeSchema = z.object({
  projectId: z.string().trim().min(1).default('devsync-workspace'),
  userId: z.string().trim().min(1).default('anonymous'),
  userName: z.string().trim().min(1).default('Developer'),
  filePath: z.string().trim().min(1),
  language: z.enum([
    'javascript',
    'typescript',
    'python',
    'c',
    'cpp',
    'java',
    'go',
    'rust',
  ]),
  sourceCode: z.string(),
  stdin: z.string().optional().default(''),
});

interface Judge0SubmissionResponse {
  token?: string;
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  message?: string | null;
  time?: string | null;
  exit_code?: number | null;
  status?: {
    id: number;
    description: string;
  };
  error?: string;
}

function encodeBase64(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64');
}

function decodeBase64(value: string | null | undefined): string {
  if (!value) return '';
  try {
    return Buffer.from(value, 'base64').toString('utf8');
  } catch {
    return value;
  }
}

function getJudge0Config() {
  const baseUrl = (process.env.JUDGE0_API_URL?.trim() || 'https://ce.judge0.com').replace(
    /\/+$/,
    '',
  );
  const apiKey = process.env.JUDGE0_API_KEY?.trim() || '';
  const rapidApiHost = process.env.JUDGE0_RAPIDAPI_HOST?.trim() || '';
  const customAuthHeader = process.env.JUDGE0_AUTH_HEADER?.trim() || '';
  const waitMode = process.env.JUDGE0_WAIT?.trim().toLowerCase() === 'true';
  const timeoutMs = Number(process.env.EXECUTION_TIMEOUT_MS || 15000);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'User-Agent': 'DevSync-IDE',
  };

  if (apiKey) {
    if (customAuthHeader) {
      headers[customAuthHeader] = apiKey;
    } else if (rapidApiHost || baseUrl.includes('rapidapi.com')) {
      headers['X-RapidAPI-Key'] = apiKey;
      headers['X-RapidAPI-Host'] = rapidApiHost || new URL(baseUrl).host;
    } else {
      headers['X-Auth-Token'] = apiKey;
    }
  } else if (rapidApiHost) {
    headers['X-RapidAPI-Host'] = rapidApiHost;
  }

  return {
    baseUrl,
    headers,
    waitMode,
    hasApiKey: Boolean(apiKey),
    timeoutMs: Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15000,
  };
}

function extractReadableError(status: number, rawBody: string, baseUrl: string): string {
  try {
    const parsed = JSON.parse(rawBody) as { error?: string; message?: string };
    if (parsed.error || parsed.message) {
      return `Judge0 (${baseUrl}) returned HTTP ${status}: ${parsed.error || parsed.message}`;
    }
  } catch {
    // Non-JSON response (e.g. Cloudflare HTML error page)
  }
  const titleMatch = rawBody.match(/<title>([^<]+)<\/title>/i);
  if (titleMatch?.[1]) {
    return `Judge0 (${baseUrl}) returned HTTP ${status}: ${titleMatch[1].trim()}`;
  }
  return `Judge0 (${baseUrl}) returned HTTP ${status}.`;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function isDockerEnabled(): boolean {
  return process.env.DOCKER_ENABLED?.trim().toLowerCase() === 'true';
}

async function persistExecution(
  record: Omit<ExecutionRecord, 'id' | 'createdAt'>,
): Promise<ExecutionRecord> {
  const nowIso = new Date().toISOString();
  if (!isDatabaseConnected()) {
    return {
      id: `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...record,
      createdAt: nowIso,
    };
  }

  try {
    const doc = await ExecutionModel.create(record);
    return {
      id: doc._id.toString(),
      projectId: doc.projectId,
      userId: doc.userId,
      userName: doc.userName,
      language: doc.language,
      command: doc.command,
      stdout: doc.stdout,
      stderr: doc.stderr,
      exitCode: doc.exitCode,
      durationMs: doc.durationMs,
      createdAt: doc.createdAt.toISOString(),
    };
  } catch (err) {
    console.error('[execute] Failed to persist execution history:', err);
    return {
      id: `exec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ...record,
      createdAt: nowIso,
    };
  }
}

async function runFallbackExecution(params: {
  language: SupportedLanguage;
  sourceCode: string;
  stdin: string;
  timeoutMs: number;
}) {
  const local = await executeWithLocalFallback(params).catch(() => null);
  if (local) return local;
  return await executeWithWandboxFallback(params).catch(() => null);
}

export async function registerExecuteRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/execute/config', async () => {
    const cfg = getJudge0Config();
    const dockerEnabled = isDockerEnabled();
    return {
      provider: dockerEnabled ? 'docker' : 'judge0',
      dockerEnabled,
      baseUrl: cfg.baseUrl,
      hasApiKey: cfg.hasApiKey,
      waitMode: cfg.waitMode,
      languages: JUDGE0_LANGUAGE_IDS,
    };
  });

  app.get('/api/executions', async (req, reply) => {
    const query = req.query as { projectId?: string; limit?: string };
    const projectId = query.projectId?.trim() || 'devsync-workspace';
    const rawLimit = Number(query.limit || 50);
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50;

    if (!isDatabaseConnected()) {
      return reply.send({ executions: [] });
    }

    const docs = await ExecutionModel.find({ projectId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    const executions: ExecutionRecord[] = docs.map((doc) => ({
      id: doc._id.toString(),
      projectId: doc.projectId,
      userId: doc.userId,
      userName: doc.userName,
      language: doc.language,
      command: doc.command,
      stdout: doc.stdout,
      stderr: doc.stderr,
      exitCode: doc.exitCode,
      durationMs: doc.durationMs,
      createdAt: new Date(doc.createdAt).toISOString(),
    }));

    return reply.send({ executions });
  });

  app.post('/api/execute', async (req, reply) => {
    const parsed = executeSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: parsed.error.issues[0]?.message || 'Invalid execution request.',
      });
    }

    const { projectId, userId, userName, filePath, language, sourceCode, stdin } =
      parsed.data;

    if (isDatabaseConnected()) {
      const project = await ProjectModel.findOne({ slug: projectId }).lean();
      if (project) {
        const authUser = getRequestUser(req);
        if (!authUser) {
          return reply.status(401).send({ error: 'Please sign in to run code.' });
        }
        const lower = authUser.email.toLowerCase();
        const isOwner =
          project.ownerId === authUser.userId || project.ownerEmail === lower;
        const collab = project.collaborators?.find(
          (c) =>
            c.status !== 'pending' &&
            (c.userId === authUser.userId || c.email.toLowerCase() === lower),
        );
        if (!isOwner && (!collab || collab.role === 'viewer')) {
          return reply.status(403).send({
            error: 'Viewers have read-only access and cannot execute code.',
          });
        }
      }
    }

    const cfg = getJudge0Config();
    const startedAt = Date.now();

    if (isDockerEnabled()) {
      try {
        const result = await executeWithDocker({
          language,
          sourceCode,
          stdin,
          timeoutMs: cfg.timeoutMs,
        });
        const record = await persistExecution({
          projectId,
          userId,
          userName,
          language,
          command: filePath,
          stdout: result.stdout,
          stderr: result.stderr,
          exitCode: result.exitCode,
          durationMs: result.durationMs,
        });
        return reply.send({ execution: record });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Failed to execute code via Docker sandbox.';
        req.log.error(err, 'Docker execution failed');
        const record = await persistExecution({
          projectId,
          userId,
          userName,
          language,
          command: filePath,
          stdout: '',
          stderr: msg,
          exitCode: 1,
          durationMs: Date.now() - startedAt,
        });
        return reply.send({ execution: record });
      }
    }

    const languageId = JUDGE0_LANGUAGE_IDS[language];

    try {
      const submitUrl = `${cfg.baseUrl}/submissions?base64_encoded=true${
        cfg.waitMode ? '&wait=true' : ''
      }`;

      const submitRes = await fetch(submitUrl, {
        method: 'POST',
        headers: cfg.headers,
        body: JSON.stringify({
          language_id: languageId,
          source_code: encodeBase64(sourceCode),
          stdin: encodeBase64(stdin),
        }),
        signal: AbortSignal.timeout(cfg.timeoutMs),
      });

      const submitText = await submitRes.text();
      if (!submitRes.ok) {
        if (!cfg.hasApiKey) {
          const fallback = await runFallbackExecution({
            language,
            sourceCode,
            stdin,
            timeoutMs: cfg.timeoutMs,
          });
          if (fallback) {
            const record = await persistExecution({
              projectId,
              userId,
              userName,
              language,
              command: filePath,
              stdout: fallback.stdout,
              stderr: fallback.stderr,
              exitCode: fallback.exitCode,
              durationMs: fallback.durationMs,
            });
            return reply.send({ execution: record });
          }
        }
        const record = await persistExecution({
          projectId,
          userId,
          userName,
          language,
          command: filePath,
          stdout: '',
          stderr: extractReadableError(submitRes.status, submitText, cfg.baseUrl),
          exitCode: 1,
          durationMs: Date.now() - startedAt,
        });
        return reply.send({ execution: record });
      }

      let result = JSON.parse(submitText) as Judge0SubmissionResponse;

      const submissionToken = result.token;
      if (submissionToken && (!result.status || result.status.id <= 2)) {
        const deadline = Date.now() + cfg.timeoutMs;
        while (Date.now() < deadline) {
          await sleep(450);
          const pollUrl = `${cfg.baseUrl}/submissions/${encodeURIComponent(
            submissionToken,
          )}?base64_encoded=true`;
          const pollRes = await fetch(pollUrl, {
            method: 'GET',
            headers: cfg.headers,
            signal: AbortSignal.timeout(cfg.timeoutMs),
          });
          const pollText = await pollRes.text();
          if (!pollRes.ok) {
            const record = await persistExecution({
              projectId,
              userId,
              userName,
              language,
              command: filePath,
              stdout: '',
              stderr: extractReadableError(pollRes.status, pollText, cfg.baseUrl),
              exitCode: 1,
              durationMs: Date.now() - startedAt,
            });
            return reply.send({ execution: record });
          }
          result = JSON.parse(pollText) as Judge0SubmissionResponse;
          if (result.status && result.status.id > 2) {
            break;
          }
        }
      }

      const stdout = decodeBase64(result.stdout);
      const stderrParts = [
        decodeBase64(result.compile_output),
        decodeBase64(result.stderr),
        decodeBase64(result.message),
      ].filter((part) => part.trim().length > 0);

      const statusId = result.status?.id ?? 0;
      const accepted = statusId === 3;
      if (!accepted && stderrParts.length === 0 && result.status?.description) {
        stderrParts.push(`Execution status: ${result.status.description}`);
      }

      const parsedTimeMs = result.time ? Math.round(Number(result.time) * 1000) : NaN;
      const durationMs =
        Number.isFinite(parsedTimeMs) && parsedTimeMs >= 0
          ? parsedTimeMs
          : Date.now() - startedAt;

      const record = await persistExecution({
        projectId,
        userId,
        userName,
        language,
        command: filePath,
        stdout,
        stderr: stderrParts.join('\n'),
        exitCode: accepted ? 0 : (result.exit_code ?? 1) || 1,
        durationMs,
      });

      return reply.send({ execution: record });
    } catch (err) {
      if (!cfg.hasApiKey) {
        const fallback = await runFallbackExecution({
          language,
          sourceCode,
          stdin,
          timeoutMs: cfg.timeoutMs,
        });
        if (fallback) {
          const record = await persistExecution({
            projectId,
            userId,
            userName,
            language,
            command: filePath,
            stdout: fallback.stdout,
            stderr: fallback.stderr,
            exitCode: fallback.exitCode,
            durationMs: fallback.durationMs,
          });
          return reply.send({ execution: record });
        }
      }
      const msg =
        err instanceof Error ? err.message : 'Failed to execute code via Judge0.';
      req.log.error(err, 'Judge0 execution failed');
      const record = await persistExecution({
        projectId,
        userId,
        userName,
        language,
        command: filePath,
        stdout: '',
        stderr: msg,
        exitCode: 1,
        durationMs: Date.now() - startedAt,
      });
      return reply.send({ execution: record });
    }
  });
}
