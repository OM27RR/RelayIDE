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
    <div className="h-9 shrink-0 border-b border-[#2C3342] bg-[#151923] flex items-center overflow-x-auto select-none">
      {openTabIds.map((id) => {
        const file = files.find((f) => f.id === id);
        if (!file) return null;
        const active = id === activeFileId;
        const meta = getLanguageMeta(file.name);

        return (
          <div
            key={id}
            onClick={() => openFile(id)}
            className={`group h-full px-3 border-r border-[#2C3342] flex items-center gap-2 text-xs cursor-pointer shrink-0 transition-colors ${
              active
                ? 'bg-[#0F1219] text-[#FFFFFF] font-medium border-t-2 border-t-[#34D399]'
                : 'bg-[#151923] text-[#CBD5E1] hover:text-[#FFFFFF] hover:bg-[#1B202C] border-t-2 border-t-transparent'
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
              className="opacity-70 group-hover:opacity-100 hover:text-[#FFFFFF] p-0.5 rounded cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
