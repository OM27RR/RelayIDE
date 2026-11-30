import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getFilePath, getLanguageMeta } from '@/utils/languageMeta';

export function QuickOpenModal() {
  const quickOpenVisible = useWorkspaceStore((s) => s.quickOpenVisible);
  const setQuickOpenVisible = useWorkspaceStore((s) => s.setQuickOpenVisible);
  const files = useWorkspaceStore((s) => s.files);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const openFile = useWorkspaceStore((s) => s.openFile);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickOpenVisible(!useWorkspaceStore.getState().quickOpenVisible);
      } else if (e.key === 'Escape' && useWorkspaceStore.getState().quickOpenVisible) {
        setQuickOpenVisible(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setQuickOpenVisible]);

  if (!quickOpenVisible) return null;

  const candidates = files
    .filter(
      (f) => f.type === 'file' && !f.removedUserIds?.includes(localUser.userId),
    )
    .map((f) => ({ file: f, path: getFilePath(f.id, files) }))
    .filter((item) => item.path.toLowerCase().includes(query.toLowerCase()));

  return (
    <div
      onClick={() => setQuickOpenVisible(false)}
      className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-20 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-lg border border-[#1F242D] bg-[#111318] shadow-2xl overflow-hidden"
      >
        <div className="px-3 py-2.5 border-b border-[#1F242D] flex items-center gap-2">
          <Search className="w-4 h-4 text-[#7D8590]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to file by name or path..."
            className="flex-1 bg-transparent text-xs text-[#E6EDF3] outline-none"
          />
        </div>
        <div className="max-h-64 overflow-y-auto py-1">
          {candidates.map(({ file, path }) => {
            const meta = getLanguageMeta(file.name);
            return (
              <button
                key={file.id}
                type="button"
                onClick={() => {
                  openFile(file.id);
                  setQuickOpenVisible(false);
                  setQuery('');
                }}
                className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs hover:bg-[#1A1F29] cursor-pointer"
              >
                <span className={`w-6 text-[10px] font-mono font-semibold ${meta.badgeColorClass}`}>
                  {meta.badgeText}
                </span>
                <span className="font-mono text-[#E6EDF3]">{path}</span>
              </button>
            );
          })}
          {candidates.length === 0 && (
            <div className="px-3 py-4 text-center text-xs text-[#7D8590]">
              No matching files found.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
