import { create } from 'zustand';
import type {
  CollaboratorRole,
  ExecutionRecord,
  FileNode,
  FileNodeType,
  ProjectCollaborator,
} from '@devsync/shared';
import {
  INITIAL_COLLABORATORS,
  INITIAL_EXECUTIONS,
  INITIAL_FILE_CONTENTS,
  INITIAL_FILES,
  INITIAL_PROJECT,
} from '@/data/mockWorkspace';
import { getFilePath, getLanguageMeta } from '@/utils/languageMeta';

export type ActivityTab = 'explorer' | 'search' | 'collaborators' | 'ai';
export type BottomTab = 'output' | 'terminal' | 'history';

interface CursorPosition {
  lineNumber: number;
  column: number;
}

interface WorkspaceState {
  projectId: string;
  projectName: string;
  role: CollaboratorRole;
  collaborators: ProjectCollaborator[];
  files: FileNode[];
  fileContents: Record<string, string>;
  expandedFolderIds: string[];
  openTabIds: string[];
  activeFileId: string | null;
  cursorPosition: CursorPosition;
  liveCursorsEnabled: boolean;
  saveStatus: 'saved' | 'saving';
  activityTab: ActivityTab;
  sidebarOpen: boolean;
  bottomTab: BottomTab;
  bottomHeight: number;
  bottomCollapsed: boolean;
  executions: ExecutionRecord[];
  activeExecutionId: string | null;
  isRunning: boolean;
  shareModalOpen: boolean;
  quickOpenVisible: boolean;

  setRole: (role: CollaboratorRole) => void;
  setActivityTab: (tab: ActivityTab) => void;
  toggleSidebar: () => void;
  toggleFolder: (folderId: string) => void;
  openFile: (fileId: string) => void;
  closeTab: (fileId: string) => void;
  updateFileContent: (fileId: string, content: string) => void;
  createNode: (name: string, type: FileNodeType, parentId: string | null) => void;
  deleteNode: (nodeId: string) => void;
  setCursorPosition: (pos: CursorPosition) => void;
  toggleLiveCursors: () => void;
  setBottomTab: (tab: BottomTab) => void;
  setBottomHeight: (height: number) => void;
  toggleBottomCollapsed: () => void;
  setActiveExecutionId: (id: string) => void;
  runActiveFile: (stdin?: string) => void;
  setShareModalOpen: (open: boolean) => void;
  setQuickOpenVisible: (open: boolean) => void;
  inviteCollaborator: (email: string, role: CollaboratorRole) => void;
}

function collectDescendantIds(rootId: string, files: FileNode[]): Set<string> {
  const ids = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const node of files) {
      if (node.parentId && ids.has(node.parentId) && !ids.has(node.id)) {
        ids.add(node.id);
        added = true;
      }
    }
  }
  return ids;
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  projectId: INITIAL_PROJECT.id,
  projectName: INITIAL_PROJECT.name,
  role: 'owner',
  collaborators: INITIAL_COLLABORATORS,
  files: INITIAL_FILES,
  fileContents: INITIAL_FILE_CONTENTS,
  expandedFolderIds: ['folder-graphs', 'folder-tests'],
  openTabIds: ['file-bfs', 'file-solver', 'file-utils', 'file-verify'],
  activeFileId: 'file-solver',
  cursorPosition: { lineNumber: 1, column: 1 },
  liveCursorsEnabled: true,
  saveStatus: 'saved',
  activityTab: 'explorer',
  sidebarOpen: true,
  bottomTab: 'output',
  bottomHeight: 220,
  bottomCollapsed: false,
  executions: INITIAL_EXECUTIONS,
  activeExecutionId: INITIAL_EXECUTIONS[0].id,
  isRunning: false,
  shareModalOpen: false,
  quickOpenVisible: false,

  setRole: (role) => set({ role }),

  setActivityTab: (tab) =>
    set((state) => ({
      activityTab: tab,
      sidebarOpen: state.activityTab === tab ? !state.sidebarOpen : true,
    })),

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),

  toggleFolder: (folderId) =>
    set((state) => {
      const exists = state.expandedFolderIds.includes(folderId);
      return {
        expandedFolderIds: exists
          ? state.expandedFolderIds.filter((id) => id !== folderId)
          : [...state.expandedFolderIds, folderId],
      };
    }),

  openFile: (fileId) =>
    set((state) => {
      const target = state.files.find((f) => f.id === fileId && f.type === 'file');
      if (!target) return state;
      const openTabIds = state.openTabIds.includes(fileId)
        ? state.openTabIds
        : [...state.openTabIds, fileId];
      return {
        openTabIds,
        activeFileId: fileId,
        cursorPosition: { lineNumber: 1, column: 1 },
      };
    }),

  closeTab: (fileId) =>
    set((state) => {
      const idx = state.openTabIds.indexOf(fileId);
      if (idx === -1) return state;
      const nextTabs = state.openTabIds.filter((id) => id !== fileId);
      let nextActive = state.activeFileId;
      if (state.activeFileId === fileId) {
        nextActive = nextTabs[idx] ?? nextTabs[idx - 1] ?? null;
      }
      return { openTabIds: nextTabs, activeFileId: nextActive };
    }),

  updateFileContent: (fileId, content) => {
    set((state) => ({
      fileContents: { ...state.fileContents, [fileId]: content },
      saveStatus: 'saving',
    }));
    window.setTimeout(() => {
      set({ saveStatus: 'saved' });
    }, 250);
  },

  createNode: (rawName, type, parentId) => {
    const name = rawName.trim();
    if (!name || get().role === 'viewer') return;
    const id = `${type}-${Date.now()}`;
    const now = new Date().toISOString();
    const meta = type === 'file' ? getLanguageMeta(name) : null;
    const newNode: FileNode = {
      id,
      name,
      type,
      parentId,
      language: meta?.supportedLanguage,
      updatedAt: now,
    };

    set((state) => ({
      files: [...state.files, newNode],
      fileContents:
        type === 'file' ? { ...state.fileContents, [id]: '' } : state.fileContents,
      expandedFolderIds:
        parentId && !state.expandedFolderIds.includes(parentId)
          ? [...state.expandedFolderIds, parentId]
          : state.expandedFolderIds,
      openTabIds: type === 'file' ? [...state.openTabIds, id] : state.openTabIds,
      activeFileId: type === 'file' ? id : state.activeFileId,
    }));
  },

  deleteNode: (nodeId) => {
    if (get().role === 'viewer') return;
    set((state) => {
      const removed = collectDescendantIds(nodeId, state.files);
      const nextTabs = state.openTabIds.filter((id) => !removed.has(id));
      const nextContents = { ...state.fileContents };
      removed.forEach((id) => delete nextContents[id]);
      const nextActive =
        state.activeFileId && removed.has(state.activeFileId)
          ? nextTabs[0] ?? null
          : state.activeFileId;
      return {
        files: state.files.filter((f) => !removed.has(f.id)),
        fileContents: nextContents,
        openTabIds: nextTabs,
        activeFileId: nextActive,
      };
    });
  },

  setCursorPosition: (cursorPosition) => set({ cursorPosition }),

  toggleLiveCursors: () =>
    set((state) => ({ liveCursorsEnabled: !state.liveCursorsEnabled })),

  setBottomTab: (bottomTab) => set({ bottomTab, bottomCollapsed: false }),

  setBottomHeight: (height) =>
    set({ bottomHeight: Math.max(120, Math.min(480, height)) }),

  toggleBottomCollapsed: () =>
    set((state) => ({ bottomCollapsed: !state.bottomCollapsed })),

  setActiveExecutionId: (activeExecutionId) =>
    set({ activeExecutionId, bottomTab: 'output', bottomCollapsed: false }),

  runActiveFile: (stdin = '') => {
    const { activeFileId, files, fileContents, projectId, role } = get();
    if (!activeFileId || role === 'viewer') return;
    const file = files.find((f) => f.id === activeFileId);
    if (!file) return;

    const meta = getLanguageMeta(file.name);
    const filePath = getFilePath(file.id, files);
    const source = fileContents[file.id] ?? '';
    const lineCount = source.split('\n').length;

    set({ isRunning: true, bottomTab: 'output', bottomCollapsed: false });

    window.setTimeout(() => {
      const record: ExecutionRecord = {
        id: `exec-${Date.now()}`,
        projectId,
        userId: 'user-du',
        userName: 'Dev User',
        language: meta.supportedLanguage,
        command: filePath,
        stdout: [
          `Running ${filePath} via ${meta.runtimeLabel} (mock Stage 1 runner)...`,
          `Loaded ${lineCount} lines${stdin ? ` with stdin (${stdin.length} chars)` : ''}.`,
          `Process exited with code 0.`,
        ].join('\n'),
        stderr: '',
        exitCode: 0,
        durationMs: Math.floor(25 + Math.random() * 60),
        createdAt: new Date().toISOString(),
      };

      set((state) => ({
        isRunning: false,
        executions: [record, ...state.executions],
        activeExecutionId: record.id,
      }));
    }, 300);
  },

  setShareModalOpen: (shareModalOpen) => set({ shareModalOpen }),

  setQuickOpenVisible: (quickOpenVisible) => set({ quickOpenVisible }),

  inviteCollaborator: (email, role) => {
    const clean = email.trim();
    if (!clean) return;
    const namePart = clean.split('@')[0] || 'Collaborator';
    const displayName = namePart
      .split(/[._-]/)
      .filter(Boolean)
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join(' ');
    const colors = ['#F59E0B', '#EC4899', '#06B6D4', '#8B5CF6'];
    const collaborator: ProjectCollaborator = {
      userId: `user-${Date.now()}`,
      name: displayName || clean,
      email: clean,
      avatarColor: colors[get().collaborators.length % colors.length],
      role,
    };
    set((state) => ({
      collaborators: [...state.collaborators, collaborator],
    }));
  },
}));
