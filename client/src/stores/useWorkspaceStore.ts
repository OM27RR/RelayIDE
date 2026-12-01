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
import type { CollabConnectionStatus } from '@/collab/yjsClient';
import {
  buildLocalUser,
  getStoredLocalUser,
  saveLocalUser,
  type LocalCollabUser,
} from '@/utils/collabIdentity';
import { getFilePath, getLanguageMeta } from '@/utils/languageMeta';

export type ActivityTab = 'explorer' | 'search' | 'collaborators' | 'ai';
export type BottomTab = 'output' | 'terminal' | 'history';
export type TypingStatus = 'idle' | 'typing';

export interface OnlinePeer {
  clientId: number;
  userId: string;
  name: string;
  color: string;
  role: CollaboratorRole;
  activeFileId: string | null;
  lineNumber?: number;
  column?: number;
  typingStatus?: TypingStatus;
}

interface WorkspaceYjsBridge {
  upsertFile: (node: FileNode) => void;
  deleteFiles: (ids: string[]) => void;
}

interface CursorPosition {
  lineNumber: number;
  column: number;
}

interface WorkspaceState {
  projectId: string;
  projectName: string;
  localUser: LocalCollabUser;
  hasJoined: boolean;
  identityPromptOpen: boolean;
  role: CollaboratorRole;
  collaborators: ProjectCollaborator[];
  onlinePeers: OnlinePeer[];
  collabStatus: CollabConnectionStatus;
  files: FileNode[];
  fileContents: Record<string, string>;
  expandedFolderIds: string[];
  openTabIds: string[];
  activeFileId: string | null;
  diagnosticCount: number;
  firstErrorLine: number | null;
  localTypingStatus: TypingStatus;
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
  removalNotice: string | null;
  yjsBridge: WorkspaceYjsBridge | null;
  jumpToLineHandler: ((line: number) => void) | null;

  setLocalUser: (patch: Partial<LocalCollabUser>) => void;
  setProjectContext: (projectId: string) => void;
  joinWorkspace: (name: string, color?: string) => void;
  setIdentityPromptOpen: (open: boolean) => void;
  setCollabStatus: (status: CollabConnectionStatus) => void;
  setOnlinePeers: (peers: OnlinePeer[]) => void;
  setLocalTypingStatus: (status: TypingStatus) => void;
  setDiagnostics: (count: number, firstErrorLine: number | null) => void;
  setJumpToLineHandler: (handler: ((line: number) => void) | null) => void;
  jumpToFirstError: () => void;
  setYjsBridge: (bridge: WorkspaceYjsBridge | null) => void;
  setFilesFromYjs: (files: FileNode[]) => void;
  removeMemberFromFile: (fileId: string, userId: string) => void;
  restoreMemberToFile: (fileId: string, userId: string) => void;
  claimFileOwnership: (fileId: string) => void;
  dismissRemovalNotice: () => void;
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

const storedUser = getStoredLocalUser();

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  projectId: INITIAL_PROJECT.id,
  projectName: INITIAL_PROJECT.name,
  localUser: storedUser ?? {
    userId: 'user-pending',
    name: 'Guest',
    color: '#6366F1',
  },
  hasJoined: storedUser !== null,
  identityPromptOpen: storedUser === null,
  role: 'owner',
  collaborators: INITIAL_COLLABORATORS,
  onlinePeers: [],
  collabStatus: 'connecting',
  files: INITIAL_FILES,
  fileContents: INITIAL_FILE_CONTENTS,
  expandedFolderIds: [],
  openTabIds: [],
  activeFileId: null,
  diagnosticCount: 0,
  firstErrorLine: null,
  localTypingStatus: 'idle',
  cursorPosition: { lineNumber: 1, column: 1 },
  liveCursorsEnabled: true,
  saveStatus: 'saved',
  activityTab: 'explorer',
  sidebarOpen: true,
  bottomTab: 'output',
  bottomHeight: 220,
  bottomCollapsed: true,
  executions: INITIAL_EXECUTIONS,
  activeExecutionId: null,
  isRunning: false,
  shareModalOpen: false,
  quickOpenVisible: false,
  removalNotice: null,
  yjsBridge: null,
  jumpToLineHandler: null,

  setLocalUser: (patch) => {
    const nextUser: LocalCollabUser = { ...get().localUser, ...patch };
    saveLocalUser(nextUser);
    set({ localUser: nextUser, hasJoined: true });
  },

  setProjectContext: (nextProjectId) => {
    const cleanId = nextProjectId.trim();
    if (!cleanId || cleanId === get().projectId) return;
    const nextName =
      cleanId === INITIAL_PROJECT.id ? INITIAL_PROJECT.name : cleanId;
    set({
      projectId: cleanId,
      projectName: nextName,
      files: [],
      fileContents: {},
      expandedFolderIds: [],
      openTabIds: [],
      activeFileId: null,
      diagnosticCount: 0,
      firstErrorLine: null,
      removalNotice: null,
    });
  },

  joinWorkspace: (name, color) => {
    const clean = name.trim();
    if (!clean) return;
    const nextUser = buildLocalUser(clean, color);
    saveLocalUser(nextUser);
    set({
      localUser: nextUser,
      hasJoined: true,
      identityPromptOpen: false,
    });
  },

  setIdentityPromptOpen: (identityPromptOpen) => set({ identityPromptOpen }),

  setCollabStatus: (collabStatus) => set({ collabStatus }),

  setOnlinePeers: (onlinePeers) => set({ onlinePeers }),

  setLocalTypingStatus: (localTypingStatus) => set({ localTypingStatus }),

  setDiagnostics: (diagnosticCount, firstErrorLine) =>
    set({ diagnosticCount, firstErrorLine }),

  setJumpToLineHandler: (jumpToLineHandler) => set({ jumpToLineHandler }),

  jumpToFirstError: () => {
    const { firstErrorLine, jumpToLineHandler } = get();
    if (firstErrorLine !== null) {
      jumpToLineHandler?.(firstErrorLine);
    }
  },

  setYjsBridge: (yjsBridge) => set({ yjsBridge }),

  setFilesFromYjs: (nextFiles) =>
    set((state) => {
      const myId = state.localUser.userId;
      const accessibleIds = new Set(
        nextFiles
          .filter((f) => !f.removedUserIds?.includes(myId))
          .map((f) => f.id),
      );
      const removedActiveFile = state.activeFileId
        ? nextFiles.find(
            (f) => f.id === state.activeFileId && f.removedUserIds?.includes(myId),
          )
        : undefined;

      const nextTabs = state.openTabIds.filter((id) => accessibleIds.has(id));
      const nextActive =
        state.activeFileId && accessibleIds.has(state.activeFileId)
          ? state.activeFileId
          : nextTabs[0] ?? null;

      return {
        files: nextFiles,
        openTabIds: nextTabs,
        activeFileId: nextActive,
        removalNotice: removedActiveFile
          ? `You were removed from "${removedActiveFile.name}" by ${
              removedActiveFile.ownerName || 'the file owner'
            }.`
          : state.removalNotice,
      };
    }),

  removeMemberFromFile: (fileId, targetUserId) => {
    const { files, localUser, yjsBridge } = get();
    const target = files.find((f) => f.id === fileId);
    if (!target || target.ownerId !== localUser.userId) return;
    if (targetUserId === target.ownerId) return;

    const existingRemoved = target.removedUserIds ?? [];
    if (existingRemoved.includes(targetUserId)) return;

    const updated: FileNode = {
      ...target,
      removedUserIds: [...existingRemoved, targetUserId],
      updatedAt: new Date().toISOString(),
    };

    yjsBridge?.upsertFile(updated);
    set((state) => ({
      files: state.files.map((f) => (f.id === fileId ? updated : f)),
    }));
  },

  restoreMemberToFile: (fileId, targetUserId) => {
    const { files, localUser, yjsBridge } = get();
    const target = files.find((f) => f.id === fileId);
    if (!target || target.ownerId !== localUser.userId) return;

    const updated: FileNode = {
      ...target,
      removedUserIds: (target.removedUserIds ?? []).filter((id) => id !== targetUserId),
      updatedAt: new Date().toISOString(),
    };

    yjsBridge?.upsertFile(updated);
    set((state) => ({
      files: state.files.map((f) => (f.id === fileId ? updated : f)),
    }));
  },

  claimFileOwnership: (fileId) => {
    const { files, localUser, yjsBridge } = get();
    const target = files.find((f) => f.id === fileId);
    if (!target || target.ownerId) return;

    const updated: FileNode = {
      ...target,
      ownerId: localUser.userId,
      ownerName: localUser.name,
      removedUserIds: target.removedUserIds ?? [],
      updatedAt: new Date().toISOString(),
    };

    yjsBridge?.upsertFile(updated);
    set((state) => ({
      files: state.files.map((f) => (f.id === fileId ? updated : f)),
    }));
  },

  dismissRemovalNotice: () => set({ removalNotice: null }),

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
      const target = state.files.find(
        (f) =>
          f.id === fileId &&
          f.type === 'file' &&
          !f.removedUserIds?.includes(state.localUser.userId),
      );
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
    const { role, localUser } = get();
    if (!name || role === 'viewer') return;
    const id = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const meta = type === 'file' ? getLanguageMeta(name) : null;
    const newNode: FileNode = {
      id,
      name,
      type,
      parentId,
      language: meta?.supportedLanguage,
      updatedAt: now,
      ownerId: localUser.userId,
      ownerName: localUser.name,
      removedUserIds: [],
    };

    get().yjsBridge?.upsertFile(newNode);

    set((state) => ({
      files: state.files.some((f) => f.id === id) ? state.files : [...state.files, newNode],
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
    const removed = collectDescendantIds(nodeId, get().files);
    get().yjsBridge?.deleteFiles(Array.from(removed));

    set((state) => {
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
    const {
      activeFileId,
      files,
      fileContents,
      projectId,
      role,
      localUser,
    } = get();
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
        userId: localUser.userId,
        userName: localUser.name,
        language: meta.supportedLanguage,
        command: filePath,
        stdout: [
          `Running ${filePath} via ${meta.runtimeLabel} (Stage 1 local runner)...`,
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
