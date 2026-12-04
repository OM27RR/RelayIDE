import { ChevronDown, ChevronUp, History, PlayCircle, TerminalSquare } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { OutputPane } from './OutputPane';
import { TerminalPane } from './TerminalPane';
import { ExecutionHistoryPane } from './ExecutionHistoryPane';

export function BottomPanel() {
  const bottomTab = useWorkspaceStore((s) => s.bottomTab);
  const bottomHeight = useWorkspaceStore((s) => s.bottomHeight);
  const bottomCollapsed = useWorkspaceStore((s) => s.bottomCollapsed);
  const executions = useWorkspaceStore((s) => s.executions);
  const setBottomTab = useWorkspaceStore((s) => s.setBottomTab);
  const setBottomHeight = useWorkspaceStore((s) => s.setBottomHeight);
  const toggleBottomCollapsed = useWorkspaceStore((s) => s.toggleBottomCollapsed);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = bottomHeight;

    const onMove = (moveEvent: MouseEvent) => {
      const delta = startY - moveEvent.clientY;
      setBottomHeight(startHeight + delta);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <section
      style={{ height: bottomCollapsed ? 36 : bottomHeight }}
      className="shrink-0 border-t border-outline-variant bg-black flex flex-col overflow-hidden"
    >
      {!bottomCollapsed && (
        <div
          onMouseDown={startResize}
          title="Drag to resize panel"
          className="h-1 cursor-row-resize hover:bg-primary/40 transition-colors shrink-0"
        />
      )}

      <div className="h-9 shrink-0 border-b border-outline-variant bg-surface-container-lowest px-4 flex items-center justify-between select-none">
        <div className="flex items-center gap-4 text-xs h-full">
          <button
            type="button"
            onClick={() => setBottomTab('output')}
            className={`h-full inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              bottomTab === 'output' && !bottomCollapsed
                ? 'border-primary text-on-surface font-medium'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <PlayCircle className="w-3.5 h-3.5" />
            <span>Output</span>
          </button>

          <button
            type="button"
            onClick={() => setBottomTab('terminal')}
            className={`h-full inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              bottomTab === 'terminal' && !bottomCollapsed
                ? 'border-primary text-on-surface font-medium'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <TerminalSquare className="w-3.5 h-3.5" />
            <span>Terminal</span>
          </button>

          <button
            type="button"
            onClick={() => setBottomTab('history')}
            className={`h-full inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              bottomTab === 'history' && !bottomCollapsed
                ? 'border-primary text-on-surface font-medium'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Execution History</span>
            <span className="px-1.5 py-0.2 rounded-full bg-surface-container-high border border-outline-variant text-[10px] text-on-surface tabular-nums">
              {executions.length}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={toggleBottomCollapsed}
          title={bottomCollapsed ? 'Expand Panel' : 'Collapse Panel'}
          className="p-1 text-on-surface-variant hover:text-on-surface cursor-pointer"
        >
          {bottomCollapsed ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {!bottomCollapsed && (
        <div className="flex-1 min-h-0 relative">
          <div className={bottomTab === 'output' ? 'h-full' : 'hidden'}>
            <OutputPane />
          </div>
          <div className={bottomTab === 'terminal' ? 'h-full' : 'hidden'}>
            <TerminalPane />
          </div>
          <div className={bottomTab === 'history' ? 'h-full' : 'hidden'}>
            <ExecutionHistoryPane />
          </div>
        </div>
      )}
    </section>
  );
}
