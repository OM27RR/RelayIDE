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

export function WorkspacePage() {
  useWorkspaceSync();

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0D0F12] text-[#E6EDF3] flex flex-col">
      <TopBar />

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
