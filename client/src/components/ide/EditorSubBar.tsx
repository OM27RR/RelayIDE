import { Check, Radio, Wifi, WifiOff } from 'lucide-react';
import type { SupportedLanguage } from '@devsync/shared';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import {
  SUPPORTED_LANGUAGES,
  getLanguageMeta,
  getLanguageMetaById,
} from '@/utils/languageMeta';

export function EditorSubBar() {
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const activeFileLanguage = useWorkspaceStore((s) => s.activeFileLanguage);
  const changeActiveFileLanguage = useWorkspaceStore(
    (s) => s.changeActiveFileLanguage,
  );
  const cursorPosition = useWorkspaceStore((s) => s.cursorPosition);
  const liveCursorsEnabled = useWorkspaceStore((s) => s.liveCursorsEnabled);
  const toggleLiveCursors = useWorkspaceStore((s) => s.toggleLiveCursors);
  const saveStatus = useWorkspaceStore((s) => s.saveStatus);
  const collabStatus = useWorkspaceStore((s) => s.collabStatus);
  const role = useWorkspaceStore((s) => s.role);

  const activeFile = files.find((f) => f.id === activeFileId);
  if (!activeFile) return null;

  const meta = activeFileLanguage
    ? getLanguageMetaById(activeFileLanguage)
    : getLanguageMeta(activeFile.name);

  return (
    <div className="h-8 shrink-0 border-b border-[#1F242D]/70 bg-[#0D0F12] px-3 flex items-center justify-between text-[11px] text-[#7D8590] select-none">
      <div className="flex items-center gap-2 font-mono">
        <select
          aria-label="Select editor language"
          disabled={role === 'viewer'}
          value={meta.supportedLanguage}
          onChange={(e) =>
            changeActiveFileLanguage(e.target.value as SupportedLanguage)
          }
          className="bg-[#161920] border border-[#1F242D] hover:border-[#30363D] rounded px-1.5 py-0.5 text-[11px] text-[#E6EDF3] outline-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.supportedLanguage} value={lang.supportedLanguage}>
              {lang.displayName}
            </option>
          ))}
        </select>

        <span>·</span>
        <span>{meta.runtimeLabel}</span>
        <span>·</span>
        <span>
          Ln {cursorPosition.lineNumber}, Col {cursorPosition.column}
        </span>
        {role === 'viewer' && (
          <span className="ml-2 px-1.5 py-0.5 rounded bg-[#1F242D] text-[#E6EDF3] font-sans text-[10px]">
            Read-only
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span
          className={`inline-flex items-center gap-1 ${
            collabStatus === 'connected'
              ? 'text-emerald-400'
              : collabStatus === 'connecting'
                ? 'text-amber-400'
                : 'text-rose-400'
          }`}
        >
          {collabStatus === 'disconnected' ? (
            <WifiOff className="w-3 h-3" />
          ) : (
            <Wifi className="w-3 h-3" />
          )}
          <span>
            {collabStatus === 'connected'
              ? 'Yjs Live'
              : collabStatus === 'connecting'
                ? 'Connecting...'
                : 'Offline'}
          </span>
        </span>

        <button
          type="button"
          onClick={toggleLiveCursors}
          className="inline-flex items-center gap-1.5 hover:text-[#E6EDF3] transition-colors cursor-pointer"
        >
          <Radio
            className={`w-3 h-3 ${
              liveCursorsEnabled ? 'text-[#818CF8]' : 'text-[#484F58]'
            }`}
          />
          <span>Live Cursors: {liveCursorsEnabled ? 'On' : 'Off'}</span>
        </button>

        <span className="inline-flex items-center gap-1 text-emerald-400">
          <Check className="w-3 h-3" />
          <span>{saveStatus === 'saving' ? 'Saving...' : 'Saved'}</span>
        </span>
      </div>
    </div>
  );
}
