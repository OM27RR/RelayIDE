import { useEffect, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function TerminalPane() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const bottomHeight = useWorkspaceStore((s) => s.bottomHeight);
  const bottomTab = useWorkspaceStore((s) => s.bottomTab);
  const bottomCollapsed = useWorkspaceStore((s) => s.bottomCollapsed);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 12,
      theme: {
        background: '#0D0F12',
        foreground: '#E6EDF3',
        cursor: '#818CF8',
      },
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(el);
    fitAddon.fit();
    fitAddonRef.current = fitAddon;

    term.writeln('\x1b[38;5;105mDevSync Sandbox Terminal\x1b[0m (Stage 1 local shell preview)');
    term.write('\x1b[32malgolab\x1b[0m$ ');

    let lineBuffer = '';
    const disposable = term.onData((data) => {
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

    const onResize = () => fitAddon.fit();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      disposable.dispose();
      term.dispose();
      fitAddonRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (bottomTab === 'terminal' && !bottomCollapsed) {
      window.requestAnimationFrame(() => fitAddonRef.current?.fit());
    }
  }, [bottomHeight, bottomTab, bottomCollapsed]);

  return <div ref={containerRef} className="h-full w-full p-2 bg-[#0D0F12]" />;
}
