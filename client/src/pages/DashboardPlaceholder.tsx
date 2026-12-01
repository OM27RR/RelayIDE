import { ArrowRight, Terminal } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function DashboardPlaceholder() {
  const projectName = useWorkspaceStore((s) => s.projectName);
  const projectId = useWorkspaceStore((s) => s.projectId);

  return (
    <div className="min-h-screen bg-[#202124] text-[#E8EAED] flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-[#3C4043] bg-[#28292C] p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Terminal className="w-4 h-4 text-[#F1F3F4]" />
          <span>DevSync Dashboard (Auth Pending)</span>
        </div>
        <p className="text-xs text-[#BDC1C6] leading-relaxed">
          Your landing page and authentication flow will connect here. Open the
          workspace below to continue working inside the IDE.
        </p>
        <Link
          to={`/workspace/${projectId}`}
          className="w-full h-9 rounded-md bg-[#F1F3F4] hover:opacity-90 text-xs font-medium text-[#202124] flex items-center justify-center gap-2 transition-colors"
        >
          <span>Open {projectName}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
