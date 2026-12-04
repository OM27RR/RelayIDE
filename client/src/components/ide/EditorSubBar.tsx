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
    <div className="h-8 shrink-0 border-b border-outline-variant bg-surface-container-low px-4 flex items-center justify-between text-[11px] text-on-surface-variant select-none">
      <div className="flex items-center gap-2 font-stitch-mono">
        <span className="text-on-surface font-medium">{meta.runtimeLabel}</span>
        <span className="text-outline-variant">·</span>
        <span className="tabular-nums">
          Ln {cursorPosition.lineNumber}, Col {cursorPosition.column}
        </span>

        {diagnosticCount > 0 && (
          <button
            type="button"
            onClick={jumpToFirstError}
            title="Jump to first syntax error"
            className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-error-container text-on-error-container hover:opacity-90 font-sans text-[10px] cursor-pointer"
          >
            <AlertCircle className="w-3 h-3" />
            <span>
              {diagnosticCount} {diagnosticCount === 1 ? 'error' : 'errors'}
            </span>
          </button>
        )}

        {role === 'viewer' && (
          <span className="ml-2 px-1.5 py-0.5 rounded bg-surface-container-high border border-outline-variant text-on-surface font-sans text-[10px]">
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
              ? 'text-success'
              : collabStatus === 'connecting'
                ? 'text-tertiary'
                : 'text-error'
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
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] transition-colors cursor-pointer ${
            aiSuggestionsEnabled
              ? 'border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline'
              : 'border-transparent text-outline hover:text-on-surface'
          }`}
        >
          <Sparkles
            className={`w-3 h-3 ${
              aiSuggesting
                ? 'text-success animate-pulse'
                : aiSuggestionsEnabled
                  ? 'text-primary'
                  : 'text-outline/50'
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
          className="inline-flex items-center hover:text-on-surface transition-colors cursor-pointer"
        >
          <Radio
            className={`w-3.5 h-3.5 ${
              liveCursorsEnabled ? 'text-primary' : 'text-outline'
            }`}
          />
        </button>

        <span className="inline-flex items-center gap-1 text-success font-medium sm:hidden">
          <Check className="w-3 h-3" />
          <span>{saveStatus === 'saving' ? 'Saving...' : 'Saved'}</span>
        </span>
      </div>
    </div>
  );
}
