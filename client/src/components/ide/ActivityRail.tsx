import { Files, Search, Sparkles, Users } from 'lucide-react';
import { useWorkspaceStore, type ActivityTab } from '@/stores/useWorkspaceStore';

const ITEMS: Array<{ id: ActivityTab; label: string; icon: typeof Files }> = [
  { id: 'explorer', label: 'Explorer', icon: Files },
  { id: 'search', label: 'Search Files', icon: Search },
  { id: 'collaborators', label: 'Collaborators', icon: Users },
  { id: 'ai', label: 'AI Assistant (Ctrl+I)', icon: Sparkles },
];

export function ActivityRail() {
  const activityTab = useWorkspaceStore((s) => s.activityTab);
  const sidebarOpen = useWorkspaceStore((s) => s.sidebarOpen);
  const setActivityTab = useWorkspaceStore((s) => s.setActivityTab);

  return (
    <aside className="w-11 shrink-0 rounded-lg border border-[#2C3342] bg-[#10131A] flex flex-col items-center py-2 gap-1.5 select-none">
      {ITEMS.map(({ id, label, icon: Icon }) => {
        const active = sidebarOpen && activityTab === id;
        return (
          <button
            key={id}
            type="button"
            title={label}
            onClick={() => setActivityTab(id)}
            className={`relative w-8 h-8 rounded-md flex items-center justify-center transition-all cursor-pointer ${
              active
                ? 'text-[#FFFFFF] bg-[#1E2533] ring-1 ring-white/15 shadow-sm'
                : 'text-[#CBD5E1] hover:text-[#FFFFFF] hover:bg-[#191E29]'
            }`}
          >
            {active && (
              <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[#34D399]" />
            )}
            <Icon className="w-4 h-4" />
          </button>
        );
      })}
    </aside>
  );
}
