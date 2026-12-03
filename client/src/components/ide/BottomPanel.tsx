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
      className="shrink-0 rounded-lg border border-[#2C3342] bg-[#0F1219] flex flex-col overflow-hidden"
    >
      {!bottomCollapsed && (
        <div
          onMouseDown={startResize}
          title="Drag to resize panel"
          className="h-1 cursor-row-resize hover:bg-[#34D399]/50 transition-colors shrink-0"
        />
      )}

      <div className="h-8 shrink-0 border-b border-[#2C3342] bg-[#151923] px-3 flex items-center justify-between select-none">
        <div className="flex items-center gap-4 text-xs h-full">
          <button
            type="button"
            onClick={() => setBottomTab('output')}
            className={`h-full inline-flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              bottomTab === 'output' && !bottomCollapsed
                ? 'border-[#34D399] text-[#FFFFFF] font-medium'
                : 'border-transparent text-[#CBD5E1] hover:text-[#FFFFFF]'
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
                ? 'border-[#34D399] text-[#FFFFFF] font-medium'
                : 'border-transparent text-[#CBD5E1] hover:text-[#FFFFFF]'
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
                ? 'border-[#34D399] text-[#FFFFFF] font-medium'
                : 'border-transparent text-[#CBD5E1] hover:text-[#FFFFFF]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Execution History</span>
            <span className="px-1.5 py-0.2 rounded-full bg-[#242B3A] border border-[#364055] text-[10px] text-[#F8FAFC]">
              {executions.length}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={toggleBottomCollapsed}
          title={bottomCollapsed ? 'Expand Panel' : 'Collapse Panel'}
          className="p-1 text-[#CBD5E1] hover:text-[#FFFFFF] cursor-pointer"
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
