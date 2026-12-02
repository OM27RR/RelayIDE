import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { SupportedLanguage } from '@devsync/shared';

const MAX_OUTPUT_BYTES = 256 * 1024;

export interface LocalExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

interface CommandCandidate {
  command: string;
  args: string[];
}

function getSafeEnv(tempDir: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH || '',
    SystemRoot: process.env.SystemRoot,
    LOCALAPPDATA: process.env.LOCALAPPDATA,
    APPDATA: process.env.APPDATA,
    HOME: tempDir,
    TMPDIR: tempDir,
    TEMP: tempDir,
    TMP: tempDir,
  };
}

function resolveJavaClassName(sourceCode: string): string {
  const match = sourceCode.match(/\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
  return match?.[1] || 'Main';
}

function spawnCommand(
  cmd: string,
  args: string[],
  cwd: string,
  stdin: string,
  timeoutMs: number,
): Promise<LocalExecutionResult> {
  const startedAt = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      env: getSafeEnv(cwd),
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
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
      reject(err);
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
}

async function runWithCandidates(
  candidates: CommandCandidate[],
  cwd: string,
  stdin: string,
  timeoutMs: number,
): Promise<LocalExecutionResult | null> {
  for (const candidate of candidates) {
    try {
      return await spawnCommand(
        candidate.command,
        candidate.args,
        cwd,
        stdin,
        timeoutMs,
      );
    } catch (err) {
      const code = (err as NodeJS.ErrnoException | null)?.code;
      if (code === 'ENOENT') continue;
      throw err;
    }
  }
  return null;
}

/**
 * Fallback runtime executor when public ce.judge0.com is unavailable.
 * Runs inside an isolated temp directory with stripped environment variables.
 */
export async function executeWithLocalFallback(params: {
  language: SupportedLanguage;
  sourceCode: string;
  stdin: string;
  timeoutMs: number;
}): Promise<LocalExecutionResult | null> {
  const { language, sourceCode, stdin, timeoutMs } = params;
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'devsync-local-'));

  try {
    if (language === 'javascript') {
      const file = path.join(tempDir, 'main.mjs');
      await fs.writeFile(file, sourceCode, 'utf8');
      return await spawnCommand(process.execPath, [file], tempDir, stdin, timeoutMs);
    }

    if (language === 'typescript') {
      const file = path.join(tempDir, 'main.ts');
      await fs.writeFile(file, sourceCode, 'utf8');
      return await spawnCommand(
        process.execPath,
        ['--experimental-strip-types', file],
        tempDir,
        stdin,
        timeoutMs,
      );
    }

    if (language === 'python') {
      const file = path.join(tempDir, 'main.py');
      await fs.writeFile(file, sourceCode, 'utf8');
      return await runWithCandidates(
        [
          { command: 'python3', args: [file] },
          { command: 'python', args: [file] },
          { command: 'py', args: ['-3', file] },
        ],
        tempDir,
        stdin,
        timeoutMs,
      );
    }

    if (language === 'go') {
      const file = path.join(tempDir, 'main.go');
      await fs.writeFile(file, sourceCode, 'utf8');
      return await runWithCandidates(
        [{ command: 'go', args: ['run', file] }],
        tempDir,
        stdin,
        timeoutMs,
      );
    }

    if (language === 'c' || language === 'cpp') {
      const ext = language === 'c' ? 'c' : 'cpp';
      const compiler = language === 'c' ? 'gcc' : 'g++';
      const srcFile = path.join(tempDir, `main.${ext}`);
      const binFile = path.join(
        tempDir,
        process.platform === 'win32' ? 'a.exe' : 'a.out',
      );
      await fs.writeFile(srcFile, sourceCode, 'utf8');
      const compile = await runWithCandidates(
        [
          {
            command: compiler,
            args:
              language === 'cpp'
                ? [srcFile, '-std=c++20', '-O2', '-o', binFile]
                : [srcFile, '-O2', '-o', binFile],
          },
        ],
        tempDir,
        '',
        timeoutMs,
      );
      if (!compile) return null;
      if (compile.exitCode !== 0) return compile;
      return await spawnCommand(binFile, [], tempDir, stdin, timeoutMs);
    }

    if (language === 'java') {
      const className = resolveJavaClassName(sourceCode);
      const srcFile = path.join(tempDir, `${className}.java`);
      await fs.writeFile(srcFile, sourceCode, 'utf8');
      const compile = await runWithCandidates(
        [{ command: 'javac', args: [srcFile] }],
        tempDir,
        '',
        timeoutMs,
      );
      if (!compile) return null;
      if (compile.exitCode !== 0) return compile;
      return await spawnCommand('java', ['-cp', tempDir, className], tempDir, stdin, timeoutMs);
    }

    if (language === 'rust') {
      const srcFile = path.join(tempDir, 'main.rs');
      const binFile = path.join(
        tempDir,
        process.platform === 'win32' ? 'a.exe' : 'a.out',
      );
      await fs.writeFile(srcFile, sourceCode, 'utf8');
      const compile = await runWithCandidates(
        [{ command: 'rustc', args: [srcFile, '-O', '-o', binFile] }],
        tempDir,
        '',
        timeoutMs,
      );
      if (!compile) return null;
      if (compile.exitCode !== 0) return compile;
      return await spawnCommand(binFile, [], tempDir, stdin, timeoutMs);
    }

    return null;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {
      // Ignore cleanup errors
    });
  }
}

const WANDBOX_COMPILERS: Partial<Record<SupportedLanguage, string>> = {
  c: 'gcc-13.2.0-c',
  cpp: 'gcc-13.2.0',
};

/** Wandbox fallback for C/C++ when local compilers and public ce.judge0.com are unavailable. */
export async function executeWithWandboxFallback(params: {
  language: SupportedLanguage;
  sourceCode: string;
  stdin: string;
  timeoutMs: number;
}): Promise<LocalExecutionResult | null> {
  const compiler = WANDBOX_COMPILERS[params.language];
  if (!compiler) return null;
  const startedAt = Date.now();
  const res = await fetch('https://wandbox.org/api/compile.json', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'DevSync-IDE',
    },
    body: JSON.stringify({
      compiler,
      code: params.sourceCode,
      stdin: params.stdin,
    }),
    signal: AbortSignal.timeout(Math.max(params.timeoutMs, 20000)),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    status?: string;
    program_output?: string;
    program_error?: string;
    compiler_output?: string;
    compiler_error?: string;
  };
  const exitCode = Number(data.status ?? 0);
  const stderr = [data.compiler_error, data.program_error]
    .filter((s): s is string => Boolean(s && s.trim()))
    .join('\n');
  return {
    stdout: data.program_output || '',
    stderr,
    exitCode: Number.isFinite(exitCode) ? exitCode : 1,
    durationMs: Date.now() - startedAt,
  };
}
