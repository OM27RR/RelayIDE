import { AlertCircle, Check, Radio, Sparkles, Wifi, WifiOff } from 'lucide-react';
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
  const aiSuggestionsEnabled = useWorkspaceStore((s) => s.aiSuggestionsEnabled);
  const aiSuggesting = useWorkspaceStore((s) => s.aiSuggesting);
  const toggleAiSuggestions = useWorkspaceStore((s) => s.toggleAiSuggestions);
  const saveStatus = useWorkspaceStore((s) => s.saveStatus);
  const collabStatus = useWorkspaceStore((s) => s.collabStatus);
  const role = useWorkspaceStore((s) => s.role);

  const activeFile = files.find((f) => f.id === activeFileId);
  if (!activeFile) return null;

  const meta = getLanguageMeta(activeFile.name);

  return (
    <div className="h-8 shrink-0 border-b border-[#3C4043] bg-[#202124] px-3 flex items-center justify-between text-[11px] text-[#9AA0A6] select-none">
      <div className="flex items-center gap-2 font-mono">
        <span className="text-[#E8EAED]">{meta.displayName}</span>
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
            className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#5C1B18] text-[#FAD2CF] hover:bg-[#5C1B18]/80 font-sans text-[10px] cursor-pointer"
          >
            <AlertCircle className="w-3 h-3" />
            <span>
              {diagnosticCount} {diagnosticCount === 1 ? 'error' : 'errors'}
            </span>
          </button>
        )}

        {role === 'viewer' && (
          <span className="ml-2 px-1.5 py-0.5 rounded bg-[#303134] text-[#E8EAED] font-sans text-[10px]">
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
              ? 'text-[#5BB974]'
              : collabStatus === 'connecting'
                ? 'text-[#FFB59A]'
                : 'text-[#F28B82]'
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
          onClick={toggleAiSuggestions}
          title={
            aiSuggestionsEnabled
              ? 'AI Inline Suggestions: On (Tab to accept) — click to disable'
              : 'AI Inline Suggestions: Off — click to enable'
          }
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] transition-colors cursor-pointer ${
            aiSuggestionsEnabled
              ? 'border-[#3C4043] bg-[#28292C] text-[#E8EAED] hover:border-[#5F6368]'
              : 'border-transparent text-[#9AA0A6]/60 hover:text-[#9AA0A6]'
          }`}
        >
          <Sparkles
            className={`w-3 h-3 ${
              aiSuggesting
                ? 'text-[#5BB974] animate-pulse'
                : aiSuggestionsEnabled
                  ? 'text-[#F1F3F4]'
                  : 'text-[#9AA0A6]/50'
            }`}
          />
          <span>
            {aiSuggesting
              ? 'Suggesting...'
              : aiSuggestionsEnabled
                ? 'AI Suggest (Tab)'
                : 'AI Off'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleLiveCursors}
          title={`Live Cursors: ${liveCursorsEnabled ? 'On' : 'Off'}`}
          aria-label={`Live Cursors: ${liveCursorsEnabled ? 'On' : 'Off'}`}
          className="inline-flex items-center hover:text-[#E8EAED] transition-colors cursor-pointer"
        >
          <Radio
            className={`w-3.5 h-3.5 ${
              liveCursorsEnabled ? 'text-[#F1F3F4]' : 'text-[#9AA0A6]/40'
            }`}
          />
        </button>

        <span className="inline-flex items-center gap-1 text-[#5BB974]">
          <Check className="w-3 h-3" />
          <span>{saveStatus === 'saving' ? 'Saving...' : 'Saved'}</span>
        </span>
      </div>
    </div>
  );
}
