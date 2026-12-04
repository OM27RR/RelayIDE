import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function ExecutionHistoryPane() {
  const executions = useWorkspaceStore((s) => s.executions);
  const activeExecutionId = useWorkspaceStore((s) => s.activeExecutionId);
  const setActiveExecutionId = useWorkspaceStore((s) => s.setActiveExecutionId);

  if (executions.length === 0) {
    return (
      <div className="p-3 text-xs font-stitch-mono text-on-surface-variant bg-black h-full">
        No executions yet.
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto divide-y divide-outline-variant/60 bg-black">
      {executions.map((record) => {
        const ok = record.exitCode === 0;
        const active = record.id === activeExecutionId;
        const timeLabel = new Date(record.createdAt).toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        return (
          <button
            key={record.id}
            type="button"
            onClick={() => setActiveExecutionId(record.id)}
            className={`w-full px-3 py-2 flex items-center justify-between text-left text-xs transition-colors cursor-pointer ${
              active ? 'bg-surface-container-high' : 'hover:bg-surface-container-lowest'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 font-stitch-mono">
              {ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 text-error shrink-0" />
              )}
              <span className="text-on-surface truncate">{record.command}</span>
              <span className="text-[11px] text-on-surface-variant font-sans">
                by {record.userName}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-stitch-mono text-on-surface-variant shrink-0">
              <span>{record.durationMs}ms</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {timeLabel}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
