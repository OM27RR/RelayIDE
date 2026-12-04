import { X } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta } from '@/utils/languageMeta';

export function EditorTabs() {
  const openTabIds = useWorkspaceStore((s) => s.openTabIds);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const files = useWorkspaceStore((s) => s.files);
  const saveStatus = useWorkspaceStore((s) => s.saveStatus);
  const collabStatus = useWorkspaceStore((s) => s.collabStatus);
  const openFile = useWorkspaceStore((s) => s.openFile);
  const closeTab = useWorkspaceStore((s) => s.closeTab);

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;
  const activeMeta = activeFile ? getLanguageMeta(activeFile.name) : null;

  const syncLabel =
    saveStatus === 'saving'
      ? 'Saving...'
      : collabStatus === 'connected'
        ? 'Saved · All changes synced'
        : collabStatus === 'connecting'
          ? 'Saved · Syncing...'
          : 'Saved locally · Offline';

  return (
    <div className="h-11 shrink-0 px-3 border-b border-outline-variant bg-surface-container-lowest flex items-center justify-between gap-2 select-none">
      <div className="flex items-center gap-1 overflow-x-auto min-w-0">
        {openTabIds.map((id) => {
          const file = files.find((f) => f.id === id);
          if (!file) return null;
          const active = id === activeFileId;

          return (
            <div
              key={id}
              onClick={() => openFile(id)}
              className={`group px-3 py-1.5 rounded-[6px] inline-flex items-center gap-1.5 font-stitch-mono text-[11px] leading-[16px] cursor-pointer shrink-0 transition-colors ${
                active
                  ? 'bg-surface-container-high text-on-surface font-medium'
                  : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
              }`}
            >
              {active && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-primary shrink-0"
                  aria-hidden="true"
                />
              )}
              <span>{file.name}</span>
              <button
                type="button"
                aria-label={`Close ${file.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(id);
                }}
                className="opacity-60 group-hover:opacity-100 hover:text-on-surface p-0.5 rounded cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      {activeFile && activeMeta && (
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-stitch-mono text-[11px] leading-[16px] text-secondary hidden sm:inline">
            {syncLabel}
          </span>
          <span className="font-stitch-mono text-[11px] leading-[16px] text-on-surface-variant px-2 py-0.5 rounded bg-surface-container-low border border-outline-variant">
            {activeMeta.displayName}
          </span>
        </div>
      )}
    </div>
  );
}
