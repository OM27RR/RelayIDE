import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { getYjsWsUrl } from '@/collab/yjsClient';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getFilePath } from '@/utils/languageMeta';

function getTerminalWsUrl(projectId: string): string {
  const base = getYjsWsUrl().replace(/\/+$/, '');
  const wsRoot = base.endsWith('/ws') ? base : `${base}/ws`;
  return `${wsRoot}/terminal?projectId=${encodeURIComponent(projectId)}`;
}

export function TerminalPane() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const projectId = useWorkspaceStore((s) => s.projectId);
  const role = useWorkspaceStore((s) => s.role);
  const bottomHeight = useWorkspaceStore((s) => s.bottomHeight);
  const bottomTab = useWorkspaceStore((s) => s.bottomTab);
  const bottomCollapsed = useWorkspaceStore((s) => s.bottomCollapsed);
  const roleRef = useRef(role);
  const warnedReadOnlyRef = useRef(false);

  useEffect(() => {
    roleRef.current = role;
    if (role !== 'viewer') {
      warnedReadOnlyRef.current = false;
    }
  }, [role]);

  const isVisible = bottomTab === 'terminal' && !bottomCollapsed;

  useEffect(() => {
    if (!isVisible || termRef.current) return;
    const el = containerRef.current;
    if (!el || el.clientWidth === 0 || el.clientHeight === 0) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: "'Sometype Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 12,
      theme: {
        background: '#000000',
        foreground: '#E8EAED',
        cursor: '#F1F3F4',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(el);
    fitAddon.fit();

    termRef.current = term;
    fitAddonRef.current = fitAddon;

    term.writeln(`\x1b[90mConnecting to DevSync terminal (${projectId})...\x1b[0m`);

    const ws = new WebSocket(getTerminalWsUrl(projectId));
    wsRef.current = ws;

    let fallbackActive = false;
    let localLine = '';

    ws.onopen = () => {
      const { files, fileContents } = useWorkspaceStore.getState();
      const syncPayload = files
        .filter((f) => f.type === 'file')
        .map((f) => ({
          path: getFilePath(f.id, files),
          content: fileContents[f.id] ?? '',
        }));
      ws.send(JSON.stringify({ type: 'sync', files: syncPayload }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          data?: string;
          mode?: string;
        };
        if (msg.type === 'ready') {
          term.writeln(
            `\x1b[32mConnected\x1b[0m \x1b[90m(mode: ${msg.mode || 'host'})\x1b[0m`,
          );
        } else if (msg.type === 'output' && typeof msg.data === 'string') {
          term.write(msg.data);
        }
      } catch {
        term.write(String(event.data));
      }
    };

    ws.onerror = () => {
      if (!fallbackActive) {
        fallbackActive = true;
        term.writeln('\r\n\x1b[33mBackend terminal unavailable; using local preview shell.\x1b[0m');
        term.write(`\x1b[32m${projectId}\x1b[0m$ `);
      }
    };

    ws.onclose = () => {
      if (!fallbackActive) {
        fallbackActive = true;
        term.writeln('\r\n\x1b[90m[Terminal disconnected]\x1b[0m');
      }
    };

    term.onData((data) => {
      if (roleRef.current === 'viewer') {
        if (!warnedReadOnlyRef.current) {
          warnedReadOnlyRef.current = true;
          term.writeln(
            '\r\n\x1b[33mRead-only mode: Viewers cannot run commands in the terminal.\x1b[0m',
          );
        }
        return;
      }

      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'input', data }));
        return;
      }

      if (data === '\r') {
        term.writeln('');
        if (localLine.trim() === 'clear') {
          term.clear();
        } else if (localLine.trim()) {
          term.writeln(`Backend offline — cannot execute "${localLine.trim()}" remotely.`);
        }
        localLine = '';
        term.write(`\x1b[32m${projectId}\x1b[0m$ `);
      } else if (data === '\u007F') {
        if (localLine.length > 0) {
          localLine = localLine.slice(0, -1);
          term.write('\b \b');
        }
      } else {
        localLine += data;
        term.write(data);
      }
    });
  }, [isVisible, projectId]);

  useEffect(() => {
    const safeFit = () => {
      const el = containerRef.current;
      if (el && el.clientWidth > 0 && el.clientHeight > 0) {
        fitAddonRef.current?.fit();
      }
    };

    if (isVisible) {
      window.requestAnimationFrame(safeFit);
    }
    window.addEventListener('resize', safeFit);
    return () => window.removeEventListener('resize', safeFit);
  }, [bottomHeight, isVisible]);

  useEffect(() => {
    return () => {
      wsRef.current?.close();
      wsRef.current = null;
      termRef.current?.dispose();
      termRef.current = null;
      fitAddonRef.current = null;
    };
  }, [projectId]);

  return <div ref={containerRef} className="h-full w-full p-2 bg-black" />;
}
