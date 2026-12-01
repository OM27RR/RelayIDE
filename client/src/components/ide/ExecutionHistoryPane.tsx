import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function ExecutionHistoryPane() {
  const executions = useWorkspaceStore((s) => s.executions);
  const activeExecutionId = useWorkspaceStore((s) => s.activeExecutionId);
  const setActiveExecutionId = useWorkspaceStore((s) => s.setActiveExecutionId);

  if (executions.length === 0) {
    return (
      <div className="p-3 text-xs font-mono text-[#9AA0A6]">
        No executions yet.
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto divide-y divide-[#3C4043]/60">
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
              active ? 'bg-[#2D2E31]' : 'hover:bg-[#28292C]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 font-mono">
              {ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#5BB974] shrink-0" />
              ) : (
                <XCircle className="w-3.5 h-3.5 text-[#F28B82] shrink-0" />
              )}
              <span className="text-[#E8EAED] truncate">{record.command}</span>
              <span className="text-[11px] text-[#BDC1C6] font-sans">
                by {record.userName}
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-mono text-[#9AA0A6] shrink-0">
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
