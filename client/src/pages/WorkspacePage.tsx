import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { AlertCircle, X } from 'lucide-react';
import { useWorkspaceSync } from '@/collab/useWorkspaceSync';
import { TopBar } from '@/components/ide/TopBar';
import { ActivityRail } from '@/components/ide/ActivityRail';
import { FileExplorer } from '@/components/ide/FileExplorer';
import { EditorTabs } from '@/components/ide/EditorTabs';
import { EditorSubBar } from '@/components/ide/EditorSubBar';
import { CodeEditor } from '@/components/ide/CodeEditor';
import { BottomPanel } from '@/components/ide/BottomPanel';
import { ShareModal } from '@/components/ide/ShareModal';
import { QuickOpenModal } from '@/components/ide/QuickOpenModal';
import { JoinWorkspaceModal } from '@/components/ide/JoinWorkspaceModal';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function WorkspacePage() {
  const { projectId } = useParams<{ projectId?: string }>();
  const activeProjectId = useWorkspaceStore((s) => s.projectId);
  const setProjectContext = useWorkspaceStore((s) => s.setProjectContext);
  const loadExecutions = useWorkspaceStore((s) => s.loadExecutions);
  const runActiveFile = useWorkspaceStore((s) => s.runActiveFile);
  const flashSaved = useWorkspaceStore((s) => s.flashSaved);

  useEffect(() => {
    if (projectId) {
      setProjectContext(projectId);
    }
  }, [projectId, setProjectContext]);

  useEffect(() => {
    void loadExecutions(activeProjectId);
  }, [activeProjectId, loadExecutions]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        void runActiveFile();
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        flashSaved();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [runActiveFile, flashSaved]);

  useWorkspaceSync();
  const removalNotice = useWorkspaceStore((s) => s.removalNotice);
  const dismissRemovalNotice = useWorkspaceStore((s) => s.dismissRemovalNotice);

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#202124] text-[#E8EAED] flex flex-col">
      <TopBar />

      {removalNotice && (
        <div className="shrink-0 bg-[#5C1B18] border-b border-[#F28B82]/30 px-4 py-1.5 flex items-center justify-between text-xs text-[#FAD2CF]">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-[#F28B82] shrink-0" />
            <span>{removalNotice}</span>
          </span>
          <button
            type="button"
            onClick={dismissRemovalNotice}
            className="text-[#FAD2CF] hover:text-[#F1F3F4] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex">
        <ActivityRail />
        <FileExplorer />

        <main className="flex-1 min-w-0 min-h-0 flex flex-col">
          <EditorTabs />
          <EditorSubBar />
          <CodeEditor />
          <BottomPanel />
        </main>
      </div>

      <ShareModal />
      <QuickOpenModal />
      <JoinWorkspaceModal />
    </div>
  );
}
