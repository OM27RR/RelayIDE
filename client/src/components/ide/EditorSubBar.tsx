import { AlertCircle, Check, Radio, Wifi, WifiOff } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta } from '@/utils/languageMeta';

export function EditorSubBar() {
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const cursorPosition = useWorkspaceStore((s) => s.cursorPosition);
  const diagnosticCount = useWorkspaceStore((s) => s.diagnosticCount);
  const jumpToFirstError = useWorkspaceStore((s) => s.jumpToFirstError);
  const liveCursorsEnabled = useWorkspaceStore((s) => s.liveCursorsEnabled);
  const toggleLiveCursors = useWorkspaceStore((s) => s.toggleLiveCursors);
  const saveStatus = useWorkspaceStore((s) => s.saveStatus);
  const collabStatus = useWorkspaceStore((s) => s.collabStatus);
  const role = useWorkspaceStore((s) => s.role);

  const activeFile = files.find((f) => f.id === activeFileId);
  if (!activeFile) return null;

  const meta = getLanguageMeta(activeFile.name);

  return (
    <div className="h-8 shrink-0 border-b border-[#1F242D]/70 bg-[#0D0F12] px-3 flex items-center justify-between text-[11px] text-[#7D8590] select-none">
      <div className="flex items-center gap-2 font-mono">
        <span className="text-[#C9D1D9]">{meta.displayName}</span>
        <span>·</span>
        <span>{meta.runtimeLabel}</span>
        <span>·</span>
        <span>
          Ln {cursorPosition.lineNumber}, Col {cursorPosition.column}
        </span>

        {diagnosticCount > 0 && (
          <button
            type="button"
            onClick={jumpToFirstError}
            title="Jump to first syntax error"
            className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 font-sans text-[10px] cursor-pointer"
          >
            <AlertCircle className="w-3 h-3" />
            <span>
              {diagnosticCount} {diagnosticCount === 1 ? 'error' : 'errors'}
            </span>
          </button>
        )}

        {role === 'viewer' && (
          <span className="ml-2 px-1.5 py-0.5 rounded bg-[#1F242D] text-[#E6EDF3] font-sans text-[10px]">
            Read-only
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span
          title={
            collabStatus === 'connected'
              ? 'Yjs Live'
              : collabStatus === 'connecting'
                ? 'Connecting...'
                : 'Offline'
          }
          aria-label={
            collabStatus === 'connected'
              ? 'Yjs Live'
              : collabStatus === 'connecting'
                ? 'Connecting'
                : 'Offline'
          }
          className={`inline-flex items-center ${
            collabStatus === 'connected'
              ? 'text-emerald-400'
              : collabStatus === 'connecting'
                ? 'text-amber-400'
                : 'text-rose-400'
          }`}
        >
          {collabStatus === 'disconnected' ? (
            <WifiOff className="w-3.5 h-3.5" />
          ) : (
            <Wifi className="w-3.5 h-3.5" />
          )}
        </span>

        <button
          type="button"
          onClick={toggleLiveCursors}
          title={`Live Cursors: ${liveCursorsEnabled ? 'On' : 'Off'}`}
          aria-label={`Live Cursors: ${liveCursorsEnabled ? 'On' : 'Off'}`}
          className="inline-flex items-center hover:text-[#E6EDF3] transition-colors cursor-pointer"
        >
          <Radio
            className={`w-3.5 h-3.5 ${
              liveCursorsEnabled ? 'text-[#818CF8]' : 'text-[#484F58]'
            }`}
          />
        </button>

        <span className="inline-flex items-center gap-1 text-emerald-400">
          <Check className="w-3 h-3" />
          <span>{saveStatus === 'saving' ? 'Saving...' : 'Saved'}</span>
        </span>
      </div>
    </div>
  );
}
