import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function ExecutionHistoryPane() {
  const executions = useWorkspaceStore((s) => s.executions);
  const activeExecutionId = useWorkspaceStore((s) => s.activeExecutionId);
  const setActiveExecutionId = useWorkspaceStore((s) => s.setActiveExecutionId);

  if (executions.length === 0) {
    return (
      <div className="p-3 text-xs font-mono text-[#7D8590]">
        No executions yet.
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto divide-y divide-[#1F242D]/60">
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
              active ? 'bg-[#161A23]' : 'hover:bg-[#14171E]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 font-mono">
              {ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              )}
              <span className="text-[#E6EDF3] truncate">{record.command}</span>
              <span className="text-[11px] text-[#7D8590] font-sans">
                by {record.userName}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-mono text-[#7D8590] shrink-0">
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
