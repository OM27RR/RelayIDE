import { Files, Search, Sparkles, Users } from 'lucide-react';
import { useWorkspaceStore, type ActivityTab } from '@/stores/useWorkspaceStore';

const ITEMS: Array<{ id: ActivityTab; label: string; icon: typeof Files }> = [
  { id: 'explorer', label: 'Explorer', icon: Files },
  { id: 'search', label: 'Search Files', icon: Search },
  { id: 'collaborators', label: 'Collaborators', icon: Users },
  { id: 'ai', label: 'AI Assistant (Stage 3)', icon: Sparkles },
];

export function ActivityRail() {
  const activityTab = useWorkspaceStore((s) => s.activityTab);
  const sidebarOpen = useWorkspaceStore((s) => s.sidebarOpen);
  const setActivityTab = useWorkspaceStore((s) => s.setActivityTab);

  return (
    <aside className="w-11 shrink-0 border-r border-[#1F242D] bg-[#0D0F12] flex flex-col items-center py-2 gap-1 select-none">
      {ITEMS.map(({ id, label, icon: Icon }) => {
        const active = sidebarOpen && activityTab === id;
        return (
          <button
            key={id}
            type="button"
            title={label}
            onClick={() => setActivityTab(id)}
            className={`relative w-8 h-8 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
              active
                ? 'text-[#E6EDF3] bg-[#161920]'
                : 'text-[#6E7681] hover:text-[#C9D1D9] hover:bg-[#161920]/60'
            }`}
          >
            {active && (
              <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[#6366F1]" />
            )}
            <Icon className="w-4 h-4" />
          </button>
        );
      })}
    </aside>
  );
}
