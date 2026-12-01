import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { SupportedLanguage } from '@devsync/shared';

interface DockerRuntimeSpec {
  image: string;
  filename: string;
  cmd: string[];
}

const MAX_OUTPUT_BYTES = 256 * 1024;

function resolveJavaClassName(sourceCode: string): string {
  const match = sourceCode.match(/\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
  return match?.[1] || 'Main';
}

function getRuntimeSpec(
  language: SupportedLanguage,
  sourceCode: string,
): DockerRuntimeSpec {
  switch (language) {
    case 'javascript':
      return {
        image: 'node:22-alpine',
        filename: 'main.js',
        cmd: ['node', '/workspace/main.js'],
      };
    case 'typescript':
      return {
        image: 'node:22-alpine',
        filename: 'main.ts',
        cmd: ['node', '--experimental-strip-types', '/workspace/main.ts'],
      };
    case 'python':
      return {
        image: 'python:3.12-alpine',
        filename: 'main.py',
        cmd: ['python3', '/workspace/main.py'],
      };
    case 'c':
      return {
        image: 'gcc:14-alpine',
        filename: 'main.c',
        cmd: ['sh', '-c', 'gcc /workspace/main.c -O2 -o /tmp/a.out && /tmp/a.out'],
      };
    case 'cpp':
      return {
        image: 'gcc:14-alpine',
        filename: 'main.cpp',
        cmd: [
          'sh',
          '-c',
          'g++ /workspace/main.cpp -std=c++20 -O2 -o /tmp/a.out && /tmp/a.out',
        ],
      };
    case 'java': {
      const className = resolveJavaClassName(sourceCode);
      return {
        image: 'eclipse-temurin:21-jdk-alpine',
        filename: `${className}.java`,
        cmd: [
          'sh',
          '-c',
          `cp /workspace/${className}.java /tmp/${className}.java && javac -d /tmp /tmp/${className}.java && java -cp /tmp ${className}`,
        ],
      };
    }
    case 'go':
      return {
        image: 'golang:1.23-alpine',
        filename: 'main.go',
        cmd: [
          'sh',
          '-c',
          'cp /workspace/main.go /tmp/main.go && GOCACHE=/tmp/gocache go run /tmp/main.go',
        ],
      };
    case 'rust':
      return {
        image: 'rust:1.82-alpine',
        filename: 'main.rs',
        cmd: ['sh', '-c', 'rustc /workspace/main.rs -O -o /tmp/a.out && /tmp/a.out'],
      };
  }
}

export interface DockerExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

/** Run code inside an isolated ephemeral Docker container with strict resource limits. */
export async function executeWithDocker(params: {
  language: SupportedLanguage;
  sourceCode: string;
  stdin: string;
  timeoutMs: number;
}): Promise<DockerExecutionResult> {
  const { language, sourceCode, stdin, timeoutMs } = params;
  const spec = getRuntimeSpec(language, sourceCode);
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'devsync-exec-'));
  const containerName = `devsync-run-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
  const startedAt = Date.now();

  try {
    await fs.writeFile(path.join(tempDir, spec.filename), sourceCode, 'utf8');

    const args = [
      'run',
      '--rm',
      '-i',
      '--name',
      containerName,
      '--network=none',
      '--cpus=0.5',
      '--memory=256m',
      '--memory-swap=256m',
      '--pids-limit=64',
      '--read-only',
      '--tmpfs',
      '/tmp:rw,exec,nosuid,size=64m',
      '--security-opt',
      'no-new-privileges',
      '-v',
      `${tempDir}:/workspace:ro`,
      spec.image,
      ...spec.cmd,
    ];

    return await new Promise<DockerExecutionResult>((resolve, reject) => {
      const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
        const killer = spawn('docker', ['rm', '-f', containerName], {
          stdio: 'ignore',
        });
        killer.on('error', () => {
          // Ignore cleanup errors
        });
      }, timeoutMs);

      child.stdout.on('data', (chunk: Buffer) => {
        if (stdout.length < MAX_OUTPUT_BYTES) {
          stdout += chunk.toString('utf8');
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        if (stderr.length < MAX_OUTPUT_BYTES) {
          stderr += chunk.toString('utf8');
        }
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        reject(
          new Error(
            `Failed to start Docker runner (${err.message}). Ensure Docker is installed and running.`,
          ),
        );
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const durationMs = Date.now() - startedAt;
        if (timedOut) {
          resolve({
            stdout: stdout.slice(0, MAX_OUTPUT_BYTES),
            stderr: `${stderr}\nExecution timed out after ${timeoutMs}ms.`.trim(),
            exitCode: 124,
            durationMs,
          });
          return;
        }
        resolve({
          stdout: stdout.slice(0, MAX_OUTPUT_BYTES),
          stderr: stderr.slice(0, MAX_OUTPUT_BYTES),
          exitCode: code ?? 1,
          durationMs,
        });
      });

      if (stdin) {
        child.stdin.write(stdin);
      }
      child.stdin.end();
    });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {
      // Ignore temp cleanup errors
    });
  }
}
