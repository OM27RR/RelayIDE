import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function TerminalPane() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const bottomHeight = useWorkspaceStore((s) => s.bottomHeight);
  const bottomTab = useWorkspaceStore((s) => s.bottomTab);
  const bottomCollapsed = useWorkspaceStore((s) => s.bottomCollapsed);

  const isVisible = bottomTab === 'terminal' && !bottomCollapsed;

  useEffect(() => {
    if (!isVisible || termRef.current) return;
    const el = containerRef.current;
    if (!el || el.clientWidth === 0 || el.clientHeight === 0) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 12,
      theme: {
        background: '#202124',
        foreground: '#E8EAED',
        cursor: '#F1F3F4',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(el);
    fitAddon.fit();

    term.writeln('\x1b[38;5;105mDevSync Sandbox Terminal\x1b[0m (Stage 1 local shell preview)');
    term.write('\x1b[32malgolab\x1b[0m$ ');

    let lineBuffer = '';
    term.onData((data) => {
      if (data === '\r') {
        term.writeln('');
        if (lineBuffer.trim() === 'clear') {
          term.clear();
        } else if (lineBuffer.trim()) {
          term.writeln(`Executed locally: ${lineBuffer.trim()} (PTY WebSocket connects in Stage 2)`);
        }
        lineBuffer = '';
        term.write('\x1b[32malgolab\x1b[0m$ ');
      } else if (data === '\u007F') {
        if (lineBuffer.length > 0) {
          lineBuffer = lineBuffer.slice(0, -1);
          term.write('\b \b');
        }
      } else {
        lineBuffer += data;
        term.write(data);
      }
    });

    termRef.current = term;
    fitAddonRef.current = fitAddon;
  }, [isVisible]);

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
      termRef.current?.dispose();
      termRef.current = null;
      fitAddonRef.current = null;
    };
  }, []);

  return <div ref={containerRef} className="h-full w-full p-2 bg-[#202124]" />;
}
