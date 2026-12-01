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
      <div className="p-3 text-xs font-mono text-[#9AA0A6]">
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
            ok ? 'text-[#5BB974]' : 'text-[#F28B82]'
          }`}
        >
          {ok ? (
            <CheckCircle2 className="w-3.5 h-3.5" />
          ) : (
            <XCircle className="w-3.5 h-3.5" />
          )}
          {ok ? 'Success' : `Exit ${record.exitCode}`}
        </span>
        <span className="text-[#E8EAED]">{record.command}</span>
        <span className="text-[#BDC1C6]">{meta.runtimeLabel}</span>
        <span className="text-[#BDC1C6]">{record.durationMs}ms</span>
        <span className="text-[#9AA0A6]">{timeLabel}</span>
      </div>

      {record.stdout && (
        <pre className="whitespace-pre-wrap text-[#E8EAED] leading-relaxed">
          {record.stdout}
        </pre>
      )}
      {record.stderr && (
        <pre className="whitespace-pre-wrap text-[#F28B82] leading-relaxed">
          {record.stderr}
        </pre>
      )}
    </div>
  );
}
