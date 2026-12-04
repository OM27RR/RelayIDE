import { create } from 'zustand';
import type {
  AiActionMode,
  AiChatMessage,
  AiChatResponse,
  CollaboratorRole,
  ExecutionRecord,
  FileNode,
  FileNodeType,
  FileNodeVisibility,
  ProjectCollaborator,
  VoiceParticipant,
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
import {
  getBoilerplateForFilename,
  getFilePath,
  getLanguageMeta,
} from '@/utils/languageMeta';
import {
  apiFetch,
  clearAuthSession,
  getStoredAuthEmail,
  getStoredAuthToken,
} from '@/utils/apiClient';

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
  updatedAt?: number;
}

interface WorkspaceYjsBridge {
  upsertFile: (node: FileNode) => void;
  deleteFiles: (ids: string[]) => void;
  setCollaboratorRole: (targetKey: string, role: CollaboratorRole | 'revoked') => void;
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
  actualProjectRole: CollaboratorRole;
  collaborators: ProjectCollaborator[];
  onlinePeers: OnlinePeer[];
  collabStatus: CollabConnectionStatus;
  workspaceCollabStatus: CollabConnectionStatus;
  syncLatencyMs: number | null;
  files: FileNode[];
  fileContents: Record<string, string>;
  pendingTemplates: Record<string, string>;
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
  dbFilesLoadedFor: string | null;
  yjsBridge: WorkspaceYjsBridge | null;
  jumpToLineHandler: ((line: number) => void) | null;
  selectedCode: string;
  applyEditorCodeHandler:
    | ((code: string, mode: 'replaceSelection' | 'replaceFile') => void)
    | null;
  aiMessages: AiChatMessage[];
  aiLoading: boolean;
  aiError: string | null;
  aiModel: string;
  aiSuggestionsEnabled: boolean;
  aiSuggesting: boolean;
  voiceJoined: boolean;
  voiceMuted: boolean;
  voiceMutedByOwner: boolean;
  voiceSpeaking: boolean;
  voiceConnecting: boolean;
  voiceError: string | null;
  voicePeers: VoiceParticipant[];
  voiceActions: {
    join: () => Promise<void>;
    leave: () => void;
    toggleMute: () => void;
    moderateMute: (targetUserId: string, muted: boolean) => void;
  } | null;

  setLocalUser: (patch: Partial<LocalCollabUser>) => void;
  setProjectContext: (projectId: string) => void;
  loadProjectWorkspace: (projectId: string) => Promise<void>;
  flushPendingSaves: () => Promise<void>;
  joinWorkspace: (name: string, color?: string) => void;
  setIdentityPromptOpen: (open: boolean) => void;
  setCollabStatus: (status: CollabConnectionStatus) => void;
  setWorkspaceCollabStatus: (status: CollabConnectionStatus) => void;
  setSyncLatencyMs: (latencyMs: number | null) => void;
  setOnlinePeers: (peers: OnlinePeer[]) => void;
  refreshProjectCollaborators: (projectId: string) => Promise<void>;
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
  setActualProjectRole: (role: CollaboratorRole) => void;
  applyLiveRoleUpdate: (nextRole: CollaboratorRole | 'revoked') => void;
  setActivityTab: (tab: ActivityTab) => void;
  toggleSidebar: () => void;
  toggleFolder: (folderId: string) => void;
  openFile: (fileId: string) => void;
  closeTab: (fileId: string) => void;
  updateFileContent: (fileId: string, content: string) => void;
  consumePendingTemplate: (fileId: string) => void;
  createNode: (
    name: string,
    type: FileNodeType,
    parentId: string | null,
    visibility?: FileNodeVisibility,
  ) => void;
  toggleNodeVisibility: (nodeId: string) => void;
  defaultNewFileVisibility: FileNodeVisibility;
  setDefaultNewFileVisibility: (visibility: FileNodeVisibility) => void;
  renameNode: (nodeId: string, newName: string) => void;
  deleteNode: (nodeId: string) => void;
  flashSaved: () => void;
  setCursorPosition: (pos: CursorPosition) => void;
  toggleLiveCursors: () => void;
  setBottomTab: (tab: BottomTab) => void;
  setBottomHeight: (height: number) => void;
  toggleBottomCollapsed: () => void;
  setActiveExecutionId: (id: string) => void;
  loadExecutions: (projectId: string) => Promise<void>;
  runActiveFile: (stdin?: string) => Promise<void>;
  setShareModalOpen: (open: boolean) => void;
  setQuickOpenVisible: (open: boolean) => void;
  inviteCollaborator: (
    email: string,
    role: CollaboratorRole,
  ) => Promise<{ ok: boolean; error?: string }>;
  updateCollaboratorRole: (
    targetEmailOrId: string,
    role: CollaboratorRole,
  ) => Promise<{ ok: boolean; error?: string }>;
  removeProjectCollaborator: (
    targetEmailOrId: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  setSelectedCode: (code: string) => void;
  setApplyEditorCodeHandler: (
    handler: ((code: string, mode: 'replaceSelection' | 'replaceFile') => void) | null,
  ) => void;
  applyAiCodeToEditor: (code: string) => void;
  sendAiPrompt: (prompt: string, mode?: AiActionMode) => Promise<void>;
  clearAiMessages: () => void;
  toggleAiSuggestions: () => void;
  setAiSuggesting: (suggesting: boolean) => void;
  setVoiceState: (
    patch: Partial<{
      voiceJoined: boolean;
      voiceMuted: boolean;
      voiceMutedByOwner: boolean;
      voiceSpeaking: boolean;
      voiceConnecting: boolean;
      voiceError: string | null;
      voicePeers: VoiceParticipant[];
    }>,
  ) => void;
  setVoiceActions: (
    actions: {
      join: () => Promise<void>;
      leave: () => void;
      toggleMute: () => void;
      moderateMute: (targetUserId: string, muted: boolean) => void;
    } | null,
  ) => void;
}

export function isNodeVisibleToUser(node: FileNode, userId: string): boolean {
  if (node.removedUserIds?.includes(userId)) return false;
  if (node.visibility === 'private' && node.ownerId && node.ownerId !== userId) {
    return false;
  }
  return true;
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

function executionStorageKey(projectId: string): string {
  return `devsync:executions:${projectId}`;
}

function workspaceStorageKey(projectId: string): string {
  return `devsync:workspace:${projectId}`;
}

function readCachedWorkspace(
  projectId: string,
): { files: FileNode[]; fileContents: Record<string, string> } | null {
  try {
    const raw = window.localStorage.getItem(workspaceStorageKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      files?: FileNode[];
      fileContents?: Record<string, string>;
    };
    if (!Array.isArray(parsed.files)) return null;
    return {
      files: parsed.files,
      fileContents:
        parsed.fileContents && typeof parsed.fileContents === 'object'
          ? parsed.fileContents
          : {},
    };
  } catch {
    return null;
  }
}

function writeCachedWorkspace(
  projectId: string,
  files: FileNode[],
  fileContents: Record<string, string>,
): void {
  try {
    window.localStorage.setItem(
      workspaceStorageKey(projectId),
      JSON.stringify({ files, fileContents }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

const contentSaveTimers = new Map<string, number>();
const pendingContentPayloads = new Map<
  string,
  { projectId: string; fileId: string; content: string }
>();
const deletedNodeIds = new Set<string>();

function persistNodeToServer(
  projectId: string,
  node: FileNode,
  content?: string,
): void {
  if (!getStoredAuthToken()) return;
  void apiFetch(`/api/projects/${encodeURIComponent(projectId)}/files`, {
    method: 'PUT',
    body: JSON.stringify({
      node,
      ...(content !== undefined ? { content } : {}),
    }),
  }).catch(() => {
    // Keep local/Yjs state if offline or project is guest-only
  });
}

function deleteNodeFromServer(projectId: string, nodeId: string): void {
  if (!getStoredAuthToken()) return;
  void apiFetch(
    `/api/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(nodeId)}`,
    { method: 'DELETE' },
  ).catch(() => {
    // Keep local/Yjs state if offline
  });
}

async function flushContentKey(key: string): Promise<void> {
  const timer = contentSaveTimers.get(key);
  if (timer !== undefined) {
    window.clearTimeout(timer);
    contentSaveTimers.delete(key);
  }
  const payload = pendingContentPayloads.get(key);
  if (!payload) return;
  pendingContentPayloads.delete(key);
  if (!getStoredAuthToken()) return;
  try {
    await apiFetch(
      `/api/projects/${encodeURIComponent(payload.projectId)}/files/${encodeURIComponent(payload.fileId)}/content`,
      {
        method: 'PATCH',
        keepalive: true,
        body: JSON.stringify({ content: payload.content }),
      },
    );
  } catch {
    // Keep local cache if offline
  }
}

function scheduleContentSave(
  projectId: string,
  fileId: string,
  content: string,
): void {
  if (!getStoredAuthToken()) return;
  const key = `${projectId}:${fileId}`;
  pendingContentPayloads.set(key, { projectId, fileId, content });
  const prevTimer = contentSaveTimers.get(key);
  if (prevTimer !== undefined) {
    window.clearTimeout(prevTimer);
  }
  const timer = window.setTimeout(() => {
    void flushContentKey(key);
  }, 600);
  contentSaveTimers.set(key, timer);
}

const DEFAULT_WELCOME_AI_MESSAGE: AiChatMessage = {
  id: 'ai-welcome',
  role: 'assistant',
  content:
    'Ask anything about your active file, highlight a snippet to refactor it, or click **Fix Error** to debug your latest execution output.',
  createdAt: new Date().toISOString(),
};

function readCachedExecutions(projectId: string): ExecutionRecord[] {
  try {
    const raw = window.localStorage.getItem(executionStorageKey(projectId));
    if (!raw) return INITIAL_EXECUTIONS;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ExecutionRecord[]) : INITIAL_EXECUTIONS;
  } catch {
    return INITIAL_EXECUTIONS;
  }
}

function writeCachedExecutions(
  projectId: string,
  executions: ExecutionRecord[],
): void {
  try {
    window.localStorage.setItem(
      executionStorageKey(projectId),
      JSON.stringify(executions.slice(0, 50)),
    );
  } catch {
    // Ignore storage quota errors
  }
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
  role: getStoredAuthToken() ? 'viewer' : 'owner',
  actualProjectRole: getStoredAuthToken() ? 'viewer' : 'owner',
  collaborators: INITIAL_COLLABORATORS,
  onlinePeers: [],
  collabStatus: 'connecting',
  workspaceCollabStatus: 'connecting',
  syncLatencyMs: null,
  files: INITIAL_FILES,
  fileContents: INITIAL_FILE_CONTENTS,
  pendingTemplates: {},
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
  executions: readCachedExecutions(INITIAL_PROJECT.id),
  activeExecutionId: null,
  isRunning: false,
  shareModalOpen: false,
  quickOpenVisible: false,
  removalNotice: null,
  dbFilesLoadedFor: null,
  yjsBridge: null,
  jumpToLineHandler: null,
  selectedCode: '',
  applyEditorCodeHandler: null,
  aiMessages: [DEFAULT_WELCOME_AI_MESSAGE],
  aiLoading: false,
  aiError: null,
  aiModel: 'gpt-4o-mini',
  aiSuggestionsEnabled: true,
  aiSuggesting: false,
  voiceJoined: false,
  voiceMuted: false,
  voiceMutedByOwner: false,
  voiceSpeaking: false,
  voiceConnecting: false,
  voiceError: null,
  voicePeers: [],
  voiceActions: null,
  defaultNewFileVisibility: 'shared',

  setDefaultNewFileVisibility: (defaultNewFileVisibility) =>
    set({ defaultNewFileVisibility }),

  setLocalUser: (patch) => {
    const nextUser: LocalCollabUser = { ...get().localUser, ...patch };
    saveLocalUser(nextUser);
    set({ localUser: nextUser, hasJoined: true });
  },

  flushPendingSaves: async () => {
    const keys = Array.from(pendingContentPayloads.keys());
    await Promise.all(keys.map((key) => flushContentKey(key)));
  },

  setProjectContext: (nextProjectId) => {
    const cleanId = nextProjectId.trim();
    if (!cleanId || cleanId === get().projectId) return;
    void get().flushPendingSaves();
    deletedNodeIds.clear();
    const cached = readCachedWorkspace(cleanId);
    const cachedFiles = cached?.files ?? [];
    const cachedContents = cached?.fileContents ?? {};
    const firstFile = cachedFiles.find((f) => f.type === 'file') ?? null;
    const nextName =
      cleanId === INITIAL_PROJECT.id ? INITIAL_PROJECT.name : cleanId;
    const hasAuth = Boolean(getStoredAuthToken());
    set({
      projectId: cleanId,
      projectName: nextName,
      role: hasAuth ? 'viewer' : 'owner',
      actualProjectRole: hasAuth ? 'viewer' : 'owner',
      collaborators: [],
      onlinePeers: [],
      workspaceCollabStatus: 'connecting',
      syncLatencyMs: null,
      files: cachedFiles,
      fileContents: cachedContents,
      pendingTemplates: {},
      expandedFolderIds: cachedFiles
        .filter((f) => f.type === 'folder' && f.parentId === null)
        .map((f) => f.id),
      openTabIds: firstFile ? [firstFile.id] : [],
      activeFileId: firstFile ? firstFile.id : null,
      diagnosticCount: 0,
      firstErrorLine: null,
      removalNotice: null,
      dbFilesLoadedFor: null,
      executions: readCachedExecutions(cleanId),
      activeExecutionId: null,
      aiMessages: [DEFAULT_WELCOME_AI_MESSAGE],
      aiError: null,
    });
  },

  loadProjectWorkspace: async (targetProjectId) => {
    const cleanId = targetProjectId.trim();
    if (!cleanId || !getStoredAuthToken()) return;

    let authEmail = (getStoredAuthEmail() || '').trim().toLowerCase();
    try {
      const meRes = await apiFetch<{
        user: { id: string; name: string; email: string; avatarColor: string };
      }>('/api/auth/me');
      if (get().projectId !== cleanId) return;
      if (meRes.user?.email) {
        authEmail = meRes.user.email.trim().toLowerCase();
      }
      if (meRes.user?.id) {
        const authUserIdentity: LocalCollabUser = {
          userId: meRes.user.id,
          name: meRes.user.name || meRes.user.email,
          color: meRes.user.avatarColor || '#6366F1',
        };
        saveLocalUser(authUserIdentity);
        set({
          localUser: authUserIdentity,
          hasJoined: true,
          identityPromptOpen: false,
        });
      }
    } catch (err) {
      if (
        err instanceof Error &&
        /not authenticated|401/i.test(err.message)
      ) {
        clearAuthSession();
        return;
      }
      // Keep local identity if offline
    }

    try {
      const projRes = await apiFetch<{
        project: {
          slug: string;
          name: string;
          ownerId: string;
          ownerEmail?: string;
          collaborators?: ProjectCollaborator[];
        };
      }>(`/api/projects/${encodeURIComponent(cleanId)}`);
      if (get().projectId !== cleanId) return;
      if (projRes.project) {
        const myId = get().localUser.userId;
        const isOwner =
          projRes.project.ownerId === myId ||
          (Boolean(authEmail) &&
            projRes.project.ownerEmail?.toLowerCase() === authEmail);
        const myCollab = projRes.project.collaborators?.find(
          (c) =>
            c.userId === myId ||
            (Boolean(authEmail) && c.email.toLowerCase() === authEmail),
        );
        const derivedRole: CollaboratorRole = isOwner
          ? 'owner'
          : myCollab?.role ?? 'viewer';
        set((state) => ({
          projectName: projRes.project.name || cleanId,
          collaborators: projRes.project.collaborators ?? state.collaborators,
          actualProjectRole: derivedRole,
          role:
            derivedRole === 'owner' && state.actualProjectRole === 'owner'
              ? state.role
              : derivedRole,
          removalNotice:
            state.removalNotice &&
            /accept your project invitation|access denied/i.test(state.removalNotice)
              ? null
              : state.removalNotice,
        }));
      }
    } catch (err) {
      if (
        err instanceof Error &&
        /access denied|accept your project invitation/i.test(err.message)
      ) {
        set({
          actualProjectRole: 'viewer',
          role: 'viewer',
          removalNotice: err.message,
        });
        return;
      }
      // Project may be local-only or offline
    }

    try {
      const filesRes = await apiFetch<{
        files: FileNode[];
        fileContents: Record<string, string>;
      }>(`/api/projects/${encodeURIComponent(cleanId)}/files`);
      if (get().projectId !== cleanId) return;

      const dbFiles = Array.isArray(filesRes.files) ? filesRes.files : [];
      const dbContents =
        filesRes.fileContents && typeof filesRes.fileContents === 'object'
          ? filesRes.fileContents
          : {};

      const currentState = get();
      // Merge DB files with any in-memory files added during this load window
      const byId = new Map<string, FileNode>();
      for (const f of dbFiles) {
        if (!deletedNodeIds.has(f.id)) byId.set(f.id, f);
      }
      for (const f of currentState.files) {
        if (!deletedNodeIds.has(f.id) && !byId.has(f.id)) {
          byId.set(f.id, f);
        }
      }
      const mergedFiles = Array.from(byId.values());
      const mergedContents: Record<string, string> = {
        ...dbContents,
        ...currentState.fileContents,
      };
      // Prefer non-empty DB content over empty placeholder if local hasn't edited yet
      for (const [fid, val] of Object.entries(dbContents)) {
        if (!(fid in currentState.fileContents) || currentState.fileContents[fid] === '') {
          mergedContents[fid] = val;
        }
      }

      const myId = currentState.localUser.userId;
      const visibleFiles = mergedFiles.filter(
        (f) => f.type === 'file' && !f.removedUserIds?.includes(myId),
      );
      const validOpenTabs = currentState.openTabIds.filter((id) =>
        visibleFiles.some((f) => f.id === id),
      );
      const nextTabs =
        validOpenTabs.length > 0
          ? validOpenTabs
          : visibleFiles[0]
            ? [visibleFiles[0].id]
            : [];
      const nextActive =
        currentState.activeFileId &&
        visibleFiles.some((f) => f.id === currentState.activeFileId)
          ? currentState.activeFileId
          : nextTabs[0] ?? null;

      writeCachedWorkspace(cleanId, mergedFiles, mergedContents);

      set({
        files: mergedFiles,
        fileContents: mergedContents,
        dbFilesLoadedFor: cleanId,
        expandedFolderIds: Array.from(
          new Set([
            ...currentState.expandedFolderIds,
            ...mergedFiles
              .filter((f) => f.type === 'folder' && f.parentId === null)
              .map((f) => f.id),
          ]),
        ),
        openTabIds: nextTabs,
        activeFileId: nextActive,
      });

      const bridge = get().yjsBridge;
      if (bridge) {
        mergedFiles.forEach((node) => bridge.upsertFile(node));
      }
    } catch {
      // Keep local/Yjs files when backend is unavailable
    }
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

  setWorkspaceCollabStatus: (workspaceCollabStatus) => set({ workspaceCollabStatus }),

  setSyncLatencyMs: (syncLatencyMs) => set({ syncLatencyMs }),

  setOnlinePeers: (onlinePeers) => set({ onlinePeers }),

  refreshProjectCollaborators: async (targetProjectId) => {
    const cleanId = targetProjectId.trim();
    if (!cleanId || !getStoredAuthToken()) return;
    try {
      const projRes = await apiFetch<{
        project: {
          slug: string;
          name: string;
          collaborators?: ProjectCollaborator[];
        };
      }>(`/api/projects/${encodeURIComponent(cleanId)}`);
      if (get().projectId !== cleanId || !projRes.project) return;
      set((state) => ({
        projectName: projRes.project.name || state.projectName,
        collaborators: projRes.project.collaborators ?? state.collaborators,
      }));
    } catch {
      // Keep existing collaborators if offline
    }
  },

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

  setFilesFromYjs: (nextFiles) => {
    const state = get();
    if (
      nextFiles.length === 0 &&
      state.files.length > 0 &&
      state.dbFilesLoadedFor === state.projectId
    ) {
      state.yjsBridge && state.files.forEach((f) => state.yjsBridge?.upsertFile(f));
      return;
    }

    const filteredIncoming = nextFiles.filter((f) => !deletedNodeIds.has(f.id));
    set((prev) => {
      const myId = prev.localUser.userId;
      const byId = new Map<string, FileNode>();
      if (prev.dbFilesLoadedFor === prev.projectId) {
        for (const f of prev.files) {
          if (!deletedNodeIds.has(f.id)) byId.set(f.id, f);
        }
      }
      for (const f of filteredIncoming) {
        byId.set(f.id, f);
      }
      const merged = Array.from(byId.values());

      const accessibleIds = new Set(
        merged
          .filter((f) => isNodeVisibleToUser(f, myId))
          .map((f) => f.id),
      );
      const removedActiveFile = prev.activeFileId
        ? merged.find(
            (f) => f.id === prev.activeFileId && f.removedUserIds?.includes(myId),
          )
        : undefined;

      const nextTabs = prev.openTabIds.filter((id) => accessibleIds.has(id));
      const nextActive =
        prev.activeFileId && accessibleIds.has(prev.activeFileId)
          ? prev.activeFileId
          : nextTabs[0] ?? null;

      writeCachedWorkspace(prev.projectId, merged, prev.fileContents);

      return {
        files: merged,
        openTabIds: nextTabs,
        activeFileId: nextActive,
        removalNotice: removedActiveFile
          ? `You were removed from "${removedActiveFile.name}" by ${
              removedActiveFile.ownerName || 'the file owner'
            }.`
          : prev.removalNotice,
      };
    });
  },

  removeMemberFromFile: (fileId, targetUserId) => {
    const { files, localUser, role, yjsBridge } = get();
    if (role === 'viewer') return;
    const target = files.find((f) => f.id === fileId);
    if (!target || (role !== 'owner' && target.ownerId !== localUser.userId)) {
      return;
    }
    if (targetUserId === target.ownerId) return;

    const existingRemoved = target.removedUserIds ?? [];
    if (existingRemoved.includes(targetUserId)) return;

    const updated: FileNode = {
      ...target,
      removedUserIds: [...existingRemoved, targetUserId],
      updatedAt: new Date().toISOString(),
    };

    yjsBridge?.upsertFile(updated);
    persistNodeToServer(get().projectId, updated);
    set((state) => ({
      files: state.files.map((f) => (f.id === fileId ? updated : f)),
    }));
  },

  restoreMemberToFile: (fileId, targetUserId) => {
    const { files, localUser, role, yjsBridge } = get();
    if (role === 'viewer') return;
    const target = files.find((f) => f.id === fileId);
    if (!target || (role !== 'owner' && target.ownerId !== localUser.userId)) {
      return;
    }

    const updated: FileNode = {
      ...target,
      removedUserIds: (target.removedUserIds ?? []).filter((id) => id !== targetUserId),
      updatedAt: new Date().toISOString(),
    };

    yjsBridge?.upsertFile(updated);
    persistNodeToServer(get().projectId, updated);
    set((state) => ({
      files: state.files.map((f) => (f.id === fileId ? updated : f)),
    }));
  },

  claimFileOwnership: (fileId) => {
    const { files, localUser, role, yjsBridge } = get();
    if (role === 'viewer') return;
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
    persistNodeToServer(get().projectId, updated);
    set((state) => ({
      files: state.files.map((f) => (f.id === fileId ? updated : f)),
    }));
  },

  dismissRemovalNotice: () => set({ removalNotice: null }),

  setRole: (role) =>
    set((state) => (state.actualProjectRole === 'owner' ? { role } : state)),

  setActualProjectRole: (actualProjectRole) =>
    set({ actualProjectRole, role: actualProjectRole }),

  applyLiveRoleUpdate: (nextRole) => {
    if (nextRole === 'revoked') {
      set({
        role: 'viewer',
        actualProjectRole: 'viewer',
        removalNotice: 'Your access to this project was revoked by the owner.',
      });
      void get().loadProjectWorkspace(get().projectId);
      return;
    }
    set((state) => ({
      actualProjectRole: nextRole,
      role:
        state.actualProjectRole === 'owner' && nextRole === 'owner'
          ? state.role
          : nextRole,
    }));
    void get().loadProjectWorkspace(get().projectId);
  },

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
          isNodeVisibleToUser(f, state.localUser.userId),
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
    const { projectId, files } = get();
    set((state) => {
      const nextContents = { ...state.fileContents, [fileId]: content };
      writeCachedWorkspace(projectId, files, nextContents);
      return {
        fileContents: nextContents,
        saveStatus: 'saving',
      };
    });
    scheduleContentSave(projectId, fileId, content);
    window.setTimeout(() => {
      set({ saveStatus: 'saved' });
    }, 250);
  },

  consumePendingTemplate: (fileId) => {
    set((state) => {
      if (!(fileId in state.pendingTemplates)) return state;
      const next = { ...state.pendingTemplates };
      delete next[fileId];
      return { pendingTemplates: next };
    });
  },

  createNode: (rawName, type, parentId, visibility) => {
    const name = rawName.trim();
    const {
      role,
      localUser,
      projectId,
      files,
      defaultNewFileVisibility,
    } = get();
    if (!name || role === 'viewer') return;
    const parentNode = parentId ? files.find((f) => f.id === parentId) : null;
    const effectiveVisibility: FileNodeVisibility =
      visibility ??
      (parentNode?.visibility === 'private'
        ? 'private'
        : defaultNewFileVisibility);
    const id = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const meta = type === 'file' ? getLanguageMeta(name) : null;
    const initialTemplate = type === 'file' ? getBoilerplateForFilename(name) : '';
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
      visibility: effectiveVisibility,
    };

    deletedNodeIds.delete(id);
    get().yjsBridge?.upsertFile(newNode);
    persistNodeToServer(
      projectId,
      newNode,
      type === 'file' ? initialTemplate : undefined,
    );

    set((state) => {
      const nextFiles = state.files.some((f) => f.id === id)
        ? state.files
        : [...state.files, newNode];
      const nextContents =
        type === 'file'
          ? { ...state.fileContents, [id]: initialTemplate }
          : state.fileContents;
      writeCachedWorkspace(projectId, nextFiles, nextContents);
      return {
        files: nextFiles,
        fileContents: nextContents,
        pendingTemplates:
          type === 'file' && initialTemplate
            ? { ...state.pendingTemplates, [id]: initialTemplate }
            : state.pendingTemplates,
        expandedFolderIds:
          parentId && !state.expandedFolderIds.includes(parentId)
            ? [...state.expandedFolderIds, parentId]
            : state.expandedFolderIds,
        openTabIds: type === 'file' ? [...state.openTabIds, id] : state.openTabIds,
        activeFileId: type === 'file' ? id : state.activeFileId,
      };
    });
  },

  toggleNodeVisibility: (nodeId) => {
    const { files, localUser, role, projectId, yjsBridge, fileContents } = get();
    if (role === 'viewer') return;
    const target = files.find((f) => f.id === nodeId);
    const isNodeOwner = !target?.ownerId || target.ownerId === localUser.userId;
    if (!target || (role !== 'owner' && !isNodeOwner)) return;

    const nextVisibility: FileNodeVisibility =
      target.visibility === 'private' ? 'shared' : 'private';
    const updated: FileNode = {
      ...target,
      visibility: nextVisibility,
      updatedAt: new Date().toISOString(),
    };

    yjsBridge?.upsertFile(updated);
    persistNodeToServer(
      projectId,
      updated,
      target.type === 'file' ? fileContents[target.id] : undefined,
    );

    set((state) => {
      const nextFiles = state.files.map((f) => (f.id === nodeId ? updated : f));
      writeCachedWorkspace(projectId, nextFiles, state.fileContents);
      return { files: nextFiles };
    });
  },

  renameNode: (nodeId, rawNewName) => {
    const clean = rawNewName.trim();
    const { role, localUser, files, yjsBridge, projectId } = get();
    if (!clean || role === 'viewer') return;
    const target = files.find((f) => f.id === nodeId);
    const isNodeOwner = !target?.ownerId || target.ownerId === localUser.userId;
    if (!target || target.name === clean || (role !== 'owner' && !isNodeOwner)) {
      return;
    }

    const meta = target.type === 'file' ? getLanguageMeta(clean) : null;
    const updated: FileNode = {
      ...target,
      name: clean,
      language: meta ? meta.supportedLanguage : target.language,
      updatedAt: new Date().toISOString(),
    };

    yjsBridge?.upsertFile(updated);
    persistNodeToServer(projectId, updated);
    set((state) => {
      const nextFiles = state.files.map((f) => (f.id === nodeId ? updated : f));
      writeCachedWorkspace(projectId, nextFiles, state.fileContents);
      return { files: nextFiles };
    });
  },

  flashSaved: () => {
    set({ saveStatus: 'saving' });
    void get().flushPendingSaves().finally(() => {
      window.setTimeout(() => {
        set({ saveStatus: 'saved' });
      }, 200);
    });
  },

  deleteNode: (nodeId) => {
    const { role, localUser, projectId, files, yjsBridge } = get();
    if (role === 'viewer') return;
    const target = files.find((f) => f.id === nodeId);
    const isNodeOwner = !target?.ownerId || target.ownerId === localUser.userId;
    if (!target || (role !== 'owner' && !isNodeOwner)) return;
    const removed = collectDescendantIds(nodeId, files);
    removed.forEach((id) => deletedNodeIds.add(id));
    yjsBridge?.deleteFiles(Array.from(removed));
    deleteNodeFromServer(projectId, nodeId);

    set((state) => {
      const nextTabs = state.openTabIds.filter((id) => !removed.has(id));
      const nextContents = { ...state.fileContents };
      removed.forEach((id) => delete nextContents[id]);
      const nextFiles = state.files.filter((f) => !removed.has(f.id));
      const nextActive =
        state.activeFileId && removed.has(state.activeFileId)
          ? nextTabs[0] ?? null
          : state.activeFileId;
      writeCachedWorkspace(projectId, nextFiles, nextContents);
      return {
        files: nextFiles,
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

  loadExecutions: async (targetProjectId) => {
    const cleanId = targetProjectId.trim();
    if (!cleanId) return;
    const cached = readCachedExecutions(cleanId);
    if (get().projectId === cleanId && cached.length > 0 && get().executions.length === 0) {
      set({ executions: cached });
    }
    try {
      const res = await apiFetch<{ executions: ExecutionRecord[] }>(
        `/api/executions?projectId=${encodeURIComponent(cleanId)}&limit=50`,
      );
      if (get().projectId !== cleanId) return;
      if (Array.isArray(res.executions) && res.executions.length > 0) {
        writeCachedExecutions(cleanId, res.executions);
        set({
          executions: res.executions,
          activeExecutionId: get().activeExecutionId ?? res.executions[0]?.id ?? null,
        });
      }
    } catch {
      // Keep cached execution history when backend is unavailable
    }
  },

  runActiveFile: async (stdin = '') => {
    const {
      activeFileId,
      files,
      fileContents,
      projectId,
      role,
      localUser,
      isRunning,
    } = get();
    if (!activeFileId || role === 'viewer' || isRunning) return;
    const file = files.find((f) => f.id === activeFileId);
    if (!file) return;

    const meta = getLanguageMeta(file.name);
    const filePath = getFilePath(file.id, files);
    const source = fileContents[file.id] ?? '';
    const startedAt = Date.now();

    set({ isRunning: true, bottomTab: 'output', bottomCollapsed: false });

    try {
      const res = await apiFetch<{ execution: ExecutionRecord }>('/api/execute', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          userId: localUser.userId,
          userName: localUser.name,
          filePath,
          language: meta.supportedLanguage,
          sourceCode: source,
          stdin,
        }),
      });

      set((state) => {
        const nextExecutions = [res.execution, ...state.executions].slice(0, 50);
        writeCachedExecutions(projectId, nextExecutions);
        return {
          isRunning: false,
          executions: nextExecutions,
          activeExecutionId: res.execution.id,
        };
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Code execution failed.';
      const record: ExecutionRecord = {
        id: `exec-${Date.now()}`,
        projectId,
        userId: localUser.userId,
        userName: localUser.name,
        language: meta.supportedLanguage,
        command: filePath,
        stdout: '',
        stderr: message,
        exitCode: 1,
        durationMs: Date.now() - startedAt,
        createdAt: new Date().toISOString(),
      };

      set((state) => {
        const nextExecutions = [record, ...state.executions].slice(0, 50);
        writeCachedExecutions(projectId, nextExecutions);
        return {
          isRunning: false,
          executions: nextExecutions,
          activeExecutionId: record.id,
        };
      });
    }
  },

  setShareModalOpen: (shareModalOpen) => set({ shareModalOpen }),

  setQuickOpenVisible: (quickOpenVisible) => set({ quickOpenVisible }),

  inviteCollaborator: async (email, role) => {
    const clean = email.trim().toLowerCase();
    if (!clean) return { ok: false, error: 'Email is required.' };

    const projectId = get().projectId;
    if (getStoredAuthToken()) {
      try {
        const res = await apiFetch<{
          project: { collaborators?: ProjectCollaborator[] };
        }>(`/api/projects/${encodeURIComponent(projectId)}/invites`, {
          method: 'POST',
          body: JSON.stringify({ email: clean, role }),
        });
        if (Array.isArray(res.project?.collaborators)) {
          set({ collaborators: res.project.collaborators });
        }
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to invite collaborator.';
        if (/only the project owner/i.test(message)) {
          void get().loadProjectWorkspace(projectId);
        }
        return {
          ok: false,
          error: message,
        };
      }
    }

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
      collaborators: state.collaborators.some(
        (c) => c.email.toLowerCase() === clean,
      )
        ? state.collaborators.map((c) =>
            c.email.toLowerCase() === clean ? { ...c, role } : c,
          )
        : [...state.collaborators, collaborator],
    }));
    return { ok: true };
  },

  updateCollaboratorRole: async (targetEmailOrId, role) => {
    if (get().actualProjectRole !== 'owner') {
      return { ok: false, error: 'Only the project owner can change collaborator roles.' };
    }
    const { projectId, collaborators, yjsBridge } = get();
    const isEmail = targetEmailOrId.includes('@');
    const matched = collaborators.find(
      (c) =>
        c.email.toLowerCase() === targetEmailOrId.toLowerCase() ||
        c.userId === targetEmailOrId,
    );
    if (matched?.role === 'owner' || role === 'owner') {
      return { ok: false, error: 'Project owner role cannot be reassigned here.' };
    }
    set((state) => ({
      collaborators: state.collaborators.map((c) =>
        c.email.toLowerCase() === targetEmailOrId.toLowerCase() ||
        c.userId === targetEmailOrId
          ? { ...c, role }
          : c,
      ),
    }));

    if (matched?.userId) {
      yjsBridge?.setCollaboratorRole(matched.userId, role);
    }
    if (matched?.email) {
      yjsBridge?.setCollaboratorRole(matched.email.toLowerCase(), role);
    }

    if (!getStoredAuthToken()) return { ok: true };
    try {
      const res = await apiFetch<{
        project: { collaborators?: ProjectCollaborator[] };
      }>(`/api/projects/${encodeURIComponent(projectId)}/collaborators`, {
        method: 'PATCH',
        body: JSON.stringify(
          isEmail
            ? { email: targetEmailOrId, role }
            : { userId: targetEmailOrId, role },
        ),
      });
      if (Array.isArray(res.project?.collaborators)) {
        set({ collaborators: res.project.collaborators });
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to update role.',
      };
    }
  },

  removeProjectCollaborator: async (targetEmailOrId) => {
    if (get().actualProjectRole !== 'owner') {
      return { ok: false, error: 'Only the project owner can remove collaborators.' };
    }
    const { projectId, collaborators, yjsBridge } = get();
    const matched = collaborators.find(
      (c) =>
        c.email.toLowerCase() === targetEmailOrId.toLowerCase() ||
        c.userId === targetEmailOrId,
    );
    set((state) => ({
      collaborators: state.collaborators.filter(
        (c) =>
          c.email.toLowerCase() !== targetEmailOrId.toLowerCase() &&
          c.userId !== targetEmailOrId,
      ),
    }));

    if (matched?.userId) {
      yjsBridge?.setCollaboratorRole(matched.userId, 'revoked');
    }
    if (matched?.email) {
      yjsBridge?.setCollaboratorRole(matched.email.toLowerCase(), 'revoked');
    }

    if (!getStoredAuthToken()) return { ok: true };
    try {
      const res = await apiFetch<{
        project: { collaborators?: ProjectCollaborator[] };
      }>(
        `/api/projects/${encodeURIComponent(projectId)}/collaborators/${encodeURIComponent(targetEmailOrId)}`,
        { method: 'DELETE' },
      );
      if (Array.isArray(res.project?.collaborators)) {
        set({ collaborators: res.project.collaborators });
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error ? err.message : 'Failed to remove collaborator.',
      };
    }
  },

  setSelectedCode: (selectedCode) => set({ selectedCode }),

  setApplyEditorCodeHandler: (applyEditorCodeHandler) =>
    set({ applyEditorCodeHandler }),

  applyAiCodeToEditor: (code) => {
    const { role, applyEditorCodeHandler, selectedCode } = get();
    if (role === 'viewer' || !applyEditorCodeHandler) return;
    applyEditorCodeHandler(
      code,
      selectedCode.trim().length > 0 ? 'replaceSelection' : 'replaceFile',
    );
  },

  clearAiMessages: () =>
    set({ aiMessages: [DEFAULT_WELCOME_AI_MESSAGE], aiError: null }),

  sendAiPrompt: async (rawPrompt, mode = 'chat') => {
    const {
      aiLoading,
      aiMessages,
      projectId,
      files,
      activeFileId,
      fileContents,
      selectedCode,
      executions,
      activeExecutionId,
    } = get();
    if (aiLoading) return;

    const modeDefaultPrompts: Record<AiActionMode, string> = {
      chat: rawPrompt.trim(),
      explain: 'Explain what the active code does step by step.',
      fix: 'Diagnose and fix the issue or error in the active code.',
      refactor: 'Refactor this code for clarity, safety, and clean structure.',
      tests: 'Write unit tests or test cases for the active code.',
    };

    const userText = rawPrompt.trim() || modeDefaultPrompts[mode];
    if (!userText) return;

    const activeFile = files.find((f) => f.id === activeFileId) ?? null;
    const latestExec =
      executions.find((e) => e.id === activeExecutionId) ?? executions[0] ?? null;
    const lastError =
      latestExec && (latestExec.exitCode !== 0 || latestExec.stderr)
        ? latestExec.stderr || `Exit code ${latestExec.exitCode}`
        : undefined;

    const userMsg: AiChatMessage = {
      id: `ai-user-${Date.now()}`,
      role: 'user',
      content: userText,
      createdAt: new Date().toISOString(),
    };

    const history = aiMessages
      .filter((m) => m.id !== 'ai-welcome')
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    set({
      aiMessages: [...aiMessages, userMsg],
      aiLoading: true,
      aiError: null,
    });

    try {
      const res = await apiFetch<AiChatResponse>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          prompt: userText,
          history,
          context: {
            projectId,
            filePath: activeFile ? getFilePath(activeFile.id, files) : undefined,
            language: activeFile ? getLanguageMeta(activeFile.name).displayName : undefined,
            fileContent: activeFile ? (fileContents[activeFile.id] ?? '') : undefined,
            selectedCode: selectedCode || undefined,
            lastError,
          },
        }),
      });

      const assistantMsg: AiChatMessage = {
        id: `ai-assistant-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        createdAt: new Date().toISOString(),
      };

      set((state) => ({
        aiMessages: [...state.aiMessages, assistantMsg],
        aiLoading: false,
        aiModel: res.model || state.aiModel,
      }));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'AI assistant request failed.';
      set({
        aiLoading: false,
        aiError: message,
      });
    }
  },

  toggleAiSuggestions: () =>
    set((state) => ({ aiSuggestionsEnabled: !state.aiSuggestionsEnabled })),

  setAiSuggesting: (aiSuggesting) => set({ aiSuggesting }),

  setVoiceState: (patch) => set(patch),

  setVoiceActions: (voiceActions) => set({ voiceActions }),
}));
