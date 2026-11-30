import { CheckCircle2, XCircle } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta } from '@/utils/languageMeta';

export function OutputPane() {
  const executions = useWorkspaceStore((s) => s.executions);
  const activeExecutionId = useWorkspaceStore((s) => s.activeExecutionId);

  const record =
    executions.find((e) => e.id === activeExecutionId) ?? executions[0] ?? null;

  if (!record) {
    return (
      <div className="p-3 text-xs font-mono text-[#7D8590]">
        Click "Run Code" to execute the active file.
      </div>
    );
  }

  const meta = getLanguageMeta(record.command);
  const ok = record.exitCode === 0;
  const timeLabel = new Date(record.createdAt).toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="h-full overflow-y-auto p-3 space-y-2.5 font-mono text-xs">
      <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
        <span
          className={`inline-flex items-center gap-1.5 font-medium ${
            ok ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {ok ? (
            <CheckCircle2 className="w-3.5 h-3.5" />
          ) : (
            <XCircle className="w-3.5 h-3.5" />
          )}
          {ok ? 'Success' : `Exit ${record.exitCode}`}
        </span>
        <span className="text-[#C9D1D9]">{record.command}</span>
        <span className="text-[#7D8590]">{meta.runtimeLabel}</span>
        <span className="text-[#7D8590]">{record.durationMs}ms</span>
        <span className="text-[#6E7681]">{timeLabel}</span>
      </div>

      {record.stdout && (
        <pre className="whitespace-pre-wrap text-[#C9D1D9] leading-relaxed">
          {record.stdout}
        </pre>
      )}
      {record.stderr && (
        <pre className="whitespace-pre-wrap text-rose-400 leading-relaxed">
          {record.stderr}
        </pre>
      )}
    </div>
  );
}
