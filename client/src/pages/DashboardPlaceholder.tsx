import { ArrowRight, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function DashboardPlaceholder() {
  const projectName = useWorkspaceStore((s) => s.projectName);
  const projectId = useWorkspaceStore((s) => s.projectId);

  return (
    <div className="min-h-screen bg-[#0D0F12] text-[#E6EDF3] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-[#1F242D] bg-[#111318] p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Terminal className="w-4 h-4 text-[#818CF8]" />
          <span>DevSync Dashboard (Auth Pending)</span>
        </div>
        <p className="text-xs text-[#8B949E] leading-relaxed">
          Your landing page and authentication flow will connect here. Open the
          workspace below to continue working inside the IDE.
        </p>
        <Link
          to={`/workspace/${projectId}`}
          className="w-full h-9 rounded-md bg-[#6366F1] hover:bg-[#5558E6] text-xs font-medium text-white flex items-center justify-center gap-2 transition-colors"
        >
          <span>Open {projectName}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
