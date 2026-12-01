import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs/promises';
import type http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACES_ROOT = path.resolve(__dirname, '../../.workspaces');

function sanitizeProjectId(raw: string | null): string {
  const clean = (raw || 'devsync-workspace')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-');
  return clean || 'devsync-workspace';
}

function safeResolveInWorkspace(workspaceDir: string, relPath: string): string | null {
  const cleaned = relPath.replace(/^[/\\]+/, '');
  if (!cleaned) return null;
  const resolved = path.resolve(workspaceDir, cleaned);
  if (!resolved.startsWith(workspaceDir + path.sep) && resolved !== workspaceDir) {
    return null;
  }
  return resolved;
}

function sendJson(conn: WebSocket, payload: Record<string, unknown>): void {
  if (conn.readyState === WebSocket.OPEN) {
    conn.send(JSON.stringify(payload));
  }
}

function spawnShellProcess(workspaceDir: string): ChildProcessWithoutNullStreams {
  const dockerEnabled = process.env.DOCKER_ENABLED?.trim().toLowerCase() === 'true';
  if (dockerEnabled) {
    return spawn(
      'docker',
      [
        'run',
        '--rm',
        '-i',
        '--network=none',
        '--cpus=0.5',
        '--memory=256m',
        '--pids-limit=64',
        '-w',
        '/workspace',
        '-v',
        `${workspaceDir}:/workspace`,
        'node:22-alpine',
        'sh',
      ],
      { stdio: ['pipe', 'pipe', 'pipe'] },
    );
  }

  if (process.platform === 'win32') {
    return spawn('cmd.exe', ['/Q'], {
      cwd: workspaceDir,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: process.env,
    });
  }

  return spawn('/bin/sh', [], {
    cwd: workspaceDir,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: process.env,
  });
}

/** Attach interactive WebSocket terminal handling to an HTTP server on /ws/terminal. */
export function attachTerminalServer(httpServer: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath !== '/ws/terminal') {
      return;
    }

    wss.handleUpgrade(req, socket, head, (conn) => {
      wss.emit('connection', conn, req);
    });
  });

  wss.on('connection', async (conn, req) => {
    const reqUrl = new URL(req.url || '/ws/terminal', 'http://localhost');
    const projectId = sanitizeProjectId(reqUrl.searchParams.get('projectId'));
    const workspaceDir = path.join(WORKSPACES_ROOT, projectId);

    await fs.mkdir(workspaceDir, { recursive: true });

    let shell: ChildProcessWithoutNullStreams | null = null;
    let lineBuffer = '';
    try {
      shell = spawnShellProcess(workspaceDir);
    } catch (err) {
      sendJson(conn, {
        type: 'output',
        data: `\r\n\x1b[31mFailed to start shell: ${
          err instanceof Error ? err.message : 'unknown error'
        }\x1b[0m\r\n`,
      });
      conn.close();
      return;
    }

    sendJson(conn, {
      type: 'ready',
      projectId,
      mode: process.env.DOCKER_ENABLED?.trim().toLowerCase() === 'true' ? 'docker' : 'host',
    });

    shell.stdout.on('data', (chunk: Buffer) => {
      sendJson(conn, { type: 'output', data: chunk.toString('utf8').replace(/\r?\n/g, '\r\n') });
    });

    shell.stderr.on('data', (chunk: Buffer) => {
      sendJson(conn, { type: 'output', data: chunk.toString('utf8').replace(/\r?\n/g, '\r\n') });
    });

    shell.on('error', (err) => {
      sendJson(conn, {
        type: 'output',
        data: `\r\n\x1b[31mShell error: ${err.message}\x1b[0m\r\n`,
      });
    });

    shell.on('close', (code) => {
      sendJson(conn, {
        type: 'output',
        data: `\r\n\x1b[33m[Shell exited with code ${code ?? 0}]\x1b[0m\r\n`,
      });
      if (conn.readyState === WebSocket.OPEN) {
        conn.close();
      }
    });

    conn.on('message', async (raw) => {
      const text = raw.toString();
      try {
        const msg = JSON.parse(text) as {
          type?: string;
          data?: string;
          files?: Array<{ path?: string; content?: string }>;
        };
        if (msg.type === 'sync' && Array.isArray(msg.files)) {
          for (const entry of msg.files) {
            if (!entry.path || typeof entry.content !== 'string') continue;
            const dest = safeResolveInWorkspace(workspaceDir, entry.path);
            if (!dest) continue;
            await fs.mkdir(path.dirname(dest), { recursive: true });
            await fs.writeFile(dest, entry.content, 'utf8');
          }
          return;
        }
        if (msg.type === 'input' && typeof msg.data === 'string' && shell && !shell.killed) {
          const input = msg.data;
          if (input === '\r' || input === '\n') {
            sendJson(conn, { type: 'output', data: '\r\n' });
            shell.stdin.write(`${lineBuffer}\n`);
            lineBuffer = '';
          } else if (input === '\u007F') {
            if (lineBuffer.length > 0) {
              lineBuffer = lineBuffer.slice(0, -1);
              sendJson(conn, { type: 'output', data: '\b \b' });
            }
          } else if (input === '\u0003') {
            lineBuffer = '';
            sendJson(conn, { type: 'output', data: '^C\r\n' });
          } else {
            lineBuffer += input;
            sendJson(conn, { type: 'output', data: input });
          }
        }
      } catch {
        if (shell && !shell.killed) {
          shell.stdin.write(text);
        }
      }
    });

    conn.on('close', () => {
      if (shell && !shell.killed) {
        shell.kill();
      }
    });
  });

  return wss;
}
