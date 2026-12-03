import { useEffect } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, X } from 'lucide-react';
import { useVoiceCall } from '@/collab/useVoiceCall';
import { useWorkspaceSync } from '@/collab/useWorkspaceSync';
import { getStoredAuthToken } from '@/utils/apiClient';
import { TopBar } from '@/components/ide/TopBar';
import { ActivityRail } from '@/components/ide/ActivityRail';
import { FileExplorer } from '@/components/ide/FileExplorer';
import { EditorTabs } from '@/components/ide/EditorTabs';
import { EditorSubBar } from '@/components/ide/EditorSubBar';
import { CodeEditor } from '@/components/ide/CodeEditor';
import { BottomPanel } from '@/components/ide/BottomPanel';
import { InviteInboxModal } from '@/components/ide/InviteInboxModal';
import { ShareModal } from '@/components/ide/ShareModal';
import { QuickOpenModal } from '@/components/ide/QuickOpenModal';
import { JoinWorkspaceModal } from '@/components/ide/JoinWorkspaceModal';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function WorkspacePage() {
  const { projectId } = useParams<{ projectId?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const activeProjectId = useWorkspaceStore((s) => s.projectId);
  const setProjectContext = useWorkspaceStore((s) => s.setProjectContext);
  const loadProjectWorkspace = useWorkspaceStore((s) => s.loadProjectWorkspace);
  const flushPendingSaves = useWorkspaceStore((s) => s.flushPendingSaves);
  const loadExecutions = useWorkspaceStore((s) => s.loadExecutions);
  const runActiveFile = useWorkspaceStore((s) => s.runActiveFile);
  const flashSaved = useWorkspaceStore((s) => s.flashSaved);
  const setActivityTab = useWorkspaceStore((s) => s.setActivityTab);

  useEffect(() => {
    if (!getStoredAuthToken()) {
      navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`, {
        replace: true,
      });
    }
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (projectId) {
      setProjectContext(projectId);
    }
  }, [projectId, setProjectContext]);

  useEffect(() => {
    if (!getStoredAuthToken()) return;
    void loadProjectWorkspace(activeProjectId).then(() => {
      if (!getStoredAuthToken()) {
        navigate(`/login?redirect=${encodeURIComponent(location.pathname)}`, {
          replace: true,
        });
      }
    });
    void loadExecutions(activeProjectId);
  }, [activeProjectId, loadProjectWorkspace, loadExecutions, location.pathname, navigate]);

  useEffect(() => {
    const onUnload = () => {
      void flushPendingSaves();
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
      void flushPendingSaves();
    };
  }, [flushPendingSaves]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        void runActiveFile();
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        flashSaved();
      } else if (e.key.toLowerCase() === 'i') {
        e.preventDefault();
        setActivityTab('ai');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runActiveFile, flashSaved, setActivityTab]);

  useWorkspaceSync();
  useVoiceCall();
  const removalNotice = useWorkspaceStore((s) => s.removalNotice);
  const dismissRemovalNotice = useWorkspaceStore((s) => s.dismissRemovalNotice);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#090B0E] text-[#F1F5F9] flex flex-col">
      <TopBar />

      {removalNotice && (
        <div className="shrink-0 bg-[#5C1B18] border-b border-[#F28B82]/40 px-4 py-1.5 flex items-center justify-between text-xs text-[#FAD2CF]">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-[#F28B82] shrink-0" />
            <span>{removalNotice}</span>
          </span>
          <button
            type="button"
            onClick={dismissRemovalNotice}
            className="text-[#FAD2CF] hover:text-[#FFFFFF] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex p-1.5 gap-1.5 bg-[#090B0E]">
        <ActivityRail />
        <FileExplorer />

        <main className="flex-1 min-w-0 min-h-0 flex flex-col gap-1.5">
          <div className="flex-1 min-h-0 flex flex-col rounded-lg border border-[#2C3342] bg-[#0F1219] overflow-hidden shadow-[0_0_0_1px_rgba(255,255,255,0.03)]">
            <EditorTabs />
            <EditorSubBar />
            <CodeEditor />
          </div>
          <BottomPanel />
        </main>
      </div>

      <ShareModal />
      <QuickOpenModal />
      <JoinWorkspaceModal />
      <InviteInboxModal
        onAccepted={(acceptedProj) => {
          if (acceptedProj.slug === activeProjectId) {
            void loadProjectWorkspace(acceptedProj.slug);
          }
        }}
      />
    </div>
  );
}
