import { Files, Search, Sparkles, Users } from 'lucide-react';
import { useWorkspaceStore, type ActivityTab } from '@/stores/useWorkspaceStore';
import { resolveOnlinePeers } from '@/utils/onlinePeers';

const ITEMS: Array<{ id: ActivityTab; label: string; icon: typeof Files }> = [
  { id: 'explorer', label: 'Explorer', icon: Files },
  { id: 'search', label: 'Search Files', icon: Search },
  { id: 'collaborators', label: 'Active Users', icon: Users },
  { id: 'ai', label: 'AI Assistant (Ctrl+I)', icon: Sparkles },
];

export function ActivityRail() {
  const activityTab = useWorkspaceStore((s) => s.activityTab);
  const sidebarOpen = useWorkspaceStore((s) => s.sidebarOpen);
  const setActivityTab = useWorkspaceStore((s) => s.setActivityTab);
  const onlinePeers = useWorkspaceStore((s) => s.onlinePeers);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const hasJoined = useWorkspaceStore((s) => s.hasJoined);
  const actualProjectRole = useWorkspaceStore((s) => s.actualProjectRole);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const cursorPosition = useWorkspaceStore((s) => s.cursorPosition);
  const localTypingStatus = useWorkspaceStore((s) => s.localTypingStatus);

  const onlineCount = resolveOnlinePeers({
    onlinePeers,
    localUser,
    hasJoined,
    role: actualProjectRole,
    activeFileId,
    cursorPosition,
    localTypingStatus,
  }).length;

  return (
    <aside className="w-11 shrink-0 border-r border-outline-variant bg-surface-container-low flex flex-col items-center py-2.5 gap-1.5 select-none">
      {ITEMS.map(({ id, label, icon: Icon }) => {
        const active = sidebarOpen && activityTab === id;
        return (
          <button
            key={id}
            type="button"
            title={id === 'collaborators' ? `${label} (${onlineCount} live)` : label}
            onClick={() => setActivityTab(id)}
            className={`relative w-8 h-8 rounded-[6px] flex items-center justify-center transition-colors cursor-pointer ${
              active
                ? 'text-primary bg-surface-container-high border border-outline-variant'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container'
            }`}
          >
            {active && (
              <span className="absolute -left-1.5 top-1.5 bottom-1.5 w-0.5 rounded-r bg-primary" />
            )}
            <Icon className="w-4 h-4" />
            {id === 'collaborators' && onlineCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-primary text-on-primary text-[9px] font-stitch-label font-semibold leading-none inline-flex items-center justify-center tabular-nums">
                {onlineCount}
              </span>
            )}
          </button>
        );
      })}
    </aside>
  );
}
