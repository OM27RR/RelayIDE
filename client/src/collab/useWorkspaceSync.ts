import { useEffect, useRef } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import type { CollaboratorRole, FileNode } from '@devsync/shared';
import { getYjsWsUrl } from '@/collab/yjsClient';
import { getStoredAuthEmail } from '@/utils/apiClient';
import { useWorkspaceStore, type OnlinePeer } from '@/stores/useWorkspaceStore';

/** Syncs the workspace file tree and live collaborator presence over Yjs WebSockets. */
export function useWorkspaceSync(): void {
  const projectId = useWorkspaceStore((s) => s.projectId);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const hasJoined = useWorkspaceStore((s) => s.hasJoined);
  const actualProjectRole = useWorkspaceStore((s) => s.actualProjectRole);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const cursorPosition = useWorkspaceStore((s) => s.cursorPosition);
  const localTypingStatus = useWorkspaceStore((s) => s.localTypingStatus);

  const providerRef = useRef<WebsocketProvider | null>(null);
  const ydocRef = useRef<Y.Doc | null>(null);

  useEffect(() => {
    const ydoc = new Y.Doc();
    const provider = new WebsocketProvider(
      getYjsWsUrl(),
      `workspace:${projectId}`,
      ydoc,
    );
    const filesMap = ydoc.getMap<FileNode>('files');
    const rolesMap = ydoc.getMap<string>('roles');
    const mountedAt = Date.now();
    let lastAppliedRoleTs = 0;

    ydocRef.current = ydoc;
    providerRef.current = provider;

    const syncFilesToStore = () => {
      useWorkspaceStore.getState().setFilesFromYjs(Array.from(filesMap.values()));
    };

    const syncRolesToStore = () => {
      const state = useWorkspaceStore.getState();
      const myId = state.localUser.userId;
      const myEmail = (getStoredAuthEmail() || '').trim().toLowerCase();
      const candidates = [
        myId ? rolesMap.get(myId) : undefined,
        myEmail ? rolesMap.get(myEmail) : undefined,
      ];
      for (const raw of candidates) {
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as {
            role?: CollaboratorRole | 'revoked';
            updatedAt?: number;
          };
          if (
            parsed.role &&
            typeof parsed.updatedAt === 'number' &&
            parsed.updatedAt >= mountedAt - 2000 &&
            parsed.updatedAt > lastAppliedRoleTs
          ) {
            lastAppliedRoleTs = parsed.updatedAt;
            state.applyLiveRoleUpdate(parsed.role);
          }
        } catch {
          // Ignore malformed role update entry
        }
      }
    };

    const syncPeersToStore = () => {
      const byUserId = new Map<string, OnlinePeer>();
      provider.awareness.getStates().forEach((state, clientId) => {
        const user = (state as { user?: Partial<OnlinePeer> }).user;
        if (!user?.name) return;
        const userId = user.userId || `client-${clientId}`;
        const candidate: OnlinePeer = {
          clientId,
          userId,
          name: user.name,
          color: user.color || '#6366F1',
          role: user.role || 'editor',
          activeFileId: user.activeFileId ?? null,
          lineNumber: user.lineNumber,
          column: user.column,
          typingStatus: user.typingStatus === 'typing' ? 'typing' : 'idle',
        };
        const existing = byUserId.get(userId);
        if (
          !existing ||
          clientId === ydoc.clientID ||
          (existing.clientId !== ydoc.clientID &&
            (candidate.typingStatus === 'typing' || clientId > existing.clientId))
        ) {
          byUserId.set(userId, candidate);
        }
      });
      useWorkspaceStore.getState().setOnlinePeers(Array.from(byUserId.values()));
    };

    const clearAwareness = () => {
      provider.awareness.setLocalState(null);
    };
    window.addEventListener('beforeunload', clearAwareness);

    filesMap.observe(syncFilesToStore);
    rolesMap.observe(syncRolesToStore);
    provider.awareness.on('change', syncPeersToStore);
    provider.on('sync', (isSynced: boolean) => {
      if (isSynced) syncFilesToStore();
    });

    useWorkspaceStore.getState().setYjsBridge({
      upsertFile: (node) => {
        ydoc.transact(() => {
          filesMap.set(node.id, node);
        });
      },
      deleteFiles: (ids) => {
        ydoc.transact(() => {
          ids.forEach((id) => filesMap.delete(id));
        });
      },
      setCollaboratorRole: (targetKey, nextRole) => {
        if (!targetKey) return;
        ydoc.transact(() => {
          rolesMap.set(
            targetKey,
            JSON.stringify({ role: nextRole, updatedAt: Date.now() }),
          );
        });
      },
    });

    return () => {
      window.removeEventListener('beforeunload', clearAwareness);
      clearAwareness();
      useWorkspaceStore.getState().setYjsBridge(null);
      filesMap.unobserve(syncFilesToStore);
      rolesMap.unobserve(syncRolesToStore);
      provider.awareness.off('change', syncPeersToStore);
      provider.destroy();
      ydoc.destroy();
      providerRef.current = null;
      ydocRef.current = null;
    };
  }, [projectId]);

  useEffect(() => {
    const provider = providerRef.current;
    if (!provider || !hasJoined) return;
    provider.awareness.setLocalStateField('user', {
      userId: localUser.userId,
      name: localUser.name,
      color: localUser.color,
      role: actualProjectRole,
      activeFileId,
      lineNumber: cursorPosition.lineNumber,
      column: cursorPosition.column,
      typingStatus: localTypingStatus,
    });
  }, [
    hasJoined,
    localUser,
    actualProjectRole,
    activeFileId,
    cursorPosition.lineNumber,
    cursorPosition.column,
    localTypingStatus,
  ]);
}
