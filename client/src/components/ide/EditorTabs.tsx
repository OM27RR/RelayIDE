import { X } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta } from '@/utils/languageMeta';

export function EditorTabs() {
  const openTabIds = useWorkspaceStore((s) => s.openTabIds);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const files = useWorkspaceStore((s) => s.files);
  const openFile = useWorkspaceStore((s) => s.openFile);
  const closeTab = useWorkspaceStore((s) => s.closeTab);

  if (openTabIds.length === 0) return null;

  return (
    <div className="h-9 shrink-0 border-b border-[#1F242D] bg-[#0F1116] flex items-center overflow-x-auto select-none">
      {openTabIds.map((id) => {
        const file = files.find((f) => f.id === id);
        if (!file) return null;
        const active = id === activeFileId;
        const meta = getLanguageMeta(file.name);

        return (
          <div
            key={id}
            onClick={() => openFile(id)}
            className={`group h-full px-3 border-r border-[#1F242D] flex items-center gap-2 text-xs cursor-pointer shrink-0 transition-colors ${
              active
                ? 'bg-[#0D0F12] text-[#E6EDF3] border-t-2 border-t-[#6366F1]'
                : 'bg-[#111318] text-[#7D8590] hover:text-[#C9D1D9] border-t-2 border-t-transparent'
            }`}
          >
            <span className={`text-[9px] font-mono font-semibold ${meta.badgeColorClass}`}>
              {meta.badgeText}
            </span>
            <span className="font-mono text-[11px]">{file.name}</span>
            <button
              type="button"
              aria-label={`Close ${file.name}`}
              onClick={(e) => {
                e.stopPropagation();
                closeTab(id);
              }}
              className="opacity-60 group-hover:opacity-100 hover:text-[#E6EDF3] p-0.5 rounded cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
