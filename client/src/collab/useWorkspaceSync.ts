import { useEffect, useRef } from 'react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import type { CollaboratorRole, FileNode } from '@devsync/shared';
import { getYjsWsUrl } from '@/collab/yjsClient';
import { apiFetch, getStoredAuthEmail, getStoredAuthToken } from '@/utils/apiClient';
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
  const latestPayloadRef = useRef<Record<string, unknown> | null>(null);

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
    let lastCollabRefreshAt = 0;
    let connectStartedAt = performance.now();

    ydocRef.current = ydoc;
    providerRef.current = provider;
    useWorkspaceStore.getState().setWorkspaceCollabStatus('connecting');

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
      const store = useWorkspaceStore.getState();
      const myUserId = store.localUser.userId;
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
          updatedAt: typeof user.updatedAt === 'number' ? user.updatedAt : 0,
        };
        const existing = byUserId.get(userId);
        if (!existing) {
          byUserId.set(userId, candidate);
          return;
        }
        if (clientId === ydoc.clientID) {
          byUserId.set(userId, candidate);
          return;
        }
        if (existing.clientId === ydoc.clientID) {
          return;
        }
        const candidateTyping = candidate.typingStatus === 'typing';
        const existingTyping = existing.typingStatus === 'typing';
        if (candidateTyping && !existingTyping) {
          byUserId.set(userId, candidate);
          return;
        }
        if (candidateTyping === existingTyping) {
          const candTs = candidate.updatedAt ?? 0;
          const prevTs = existing.updatedAt ?? 0;
          if (candTs > prevTs || (candTs === prevTs && clientId > existing.clientId)) {
            byUserId.set(userId, candidate);
          }
        }
      });

      const sortedPeers = Array.from(byUserId.values()).sort((a, b) => {
        if (a.userId === myUserId && b.userId !== myUserId) return -1;
        if (b.userId === myUserId && a.userId !== myUserId) return 1;
        const aTyping = a.typingStatus === 'typing' ? 1 : 0;
        const bTyping = b.typingStatus === 'typing' ? 1 : 0;
        if (aTyping !== bTyping) return bTyping - aTyping;
        const nameCmp = a.name.localeCompare(b.name);
        return nameCmp !== 0 ? nameCmp : a.userId.localeCompare(b.userId);
      });

      store.setOnlinePeers(sortedPeers);

      // If a newly accepted collaborator joined via Yjs before our REST list updated, refresh collaborators
      if (getStoredAuthToken()) {
        const hasUnknownOrPendingPeer = sortedPeers.some((peer) => {
          if (peer.userId === myUserId || peer.userId.startsWith('client-')) return false;
          const matched = store.collaborators.find((c) => c.userId === peer.userId);
          return !matched || matched.status === 'pending';
        });
        const now = Date.now();
        if (hasUnknownOrPendingPeer && now - lastCollabRefreshAt > 5000) {
          lastCollabRefreshAt = now;
          void store.refreshProjectCollaborators(projectId);
        }
      }
    };

    const publishLatestAwareness = () => {
      if (!latestPayloadRef.current) return;
      provider.awareness.setLocalStateField('user', {
        ...latestPayloadRef.current,
        updatedAt: Date.now(),
      });
    };

    const measureLatency = async () => {
      if (document.visibilityState === 'hidden') return;
      const start = performance.now();
      try {
        await apiFetch('/api/health');
        const elapsed = Math.max(1, Math.round(performance.now() - start));
        if (providerRef.current === provider) {
          useWorkspaceStore.getState().setSyncLatencyMs(elapsed);
        }
      } catch {
        // Keep last known latency or null if unreachable
      }
    };

    const clearAwareness = () => {
      provider.awareness.setLocalState(null);
    };
    const onResumeVisibility = () => {
      if (document.visibilityState === 'visible') {
        publishLatestAwareness();
        syncPeersToStore();
      }
    };
    const onWindowFocus = () => {
      publishLatestAwareness();
      syncPeersToStore();
    };

    window.addEventListener('beforeunload', clearAwareness);
    window.addEventListener('pagehide', clearAwareness);
    document.addEventListener('visibilitychange', onResumeVisibility);
    window.addEventListener('focus', onWindowFocus);

    const onStatus = ({
      status,
    }: {
      status: 'connected' | 'disconnected' | 'connecting';
    }) => {
      useWorkspaceStore.getState().setWorkspaceCollabStatus(status);
      if (status === 'connecting') {
        connectStartedAt = performance.now();
      } else if (status === 'connected') {
        publishLatestAwareness();
        syncPeersToStore();
        void measureLatency();
      } else if (status === 'disconnected') {
        useWorkspaceStore.getState().setSyncLatencyMs(null);
      }
    };

    const onSync = (isSynced: boolean) => {
      if (isSynced) {
        const handshakeMs = Math.max(1, Math.round(performance.now() - connectStartedAt));
        if (useWorkspaceStore.getState().syncLatencyMs === null) {
          useWorkspaceStore.getState().setSyncLatencyMs(handshakeMs);
        }
        syncFilesToStore();
        publishLatestAwareness();
        syncPeersToStore();
      }
    };

    filesMap.observe(syncFilesToStore);
    rolesMap.observe(syncRolesToStore);
    provider.awareness.on('change', syncPeersToStore);
    provider.on('status', onStatus);
    provider.on('sync', onSync);

    const latencyTimer = window.setInterval(() => {
      if (useWorkspaceStore.getState().workspaceCollabStatus === 'connected') {
        void measureLatency();
      }
    }, 15000);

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
      window.clearInterval(latencyTimer);
      window.removeEventListener('beforeunload', clearAwareness);
      window.removeEventListener('pagehide', clearAwareness);
      document.removeEventListener('visibilitychange', onResumeVisibility);
      window.removeEventListener('focus', onWindowFocus);
      clearAwareness();
      useWorkspaceStore.getState().setYjsBridge(null);
      filesMap.unobserve(syncFilesToStore);
      rolesMap.unobserve(syncRolesToStore);
      provider.awareness.off('change', syncPeersToStore);
      provider.off('status', onStatus);
      provider.off('sync', onSync);
      provider.destroy();
      ydoc.destroy();
      providerRef.current = null;
      ydocRef.current = null;
    };
  }, [projectId]);

  useEffect(() => {
    const provider = providerRef.current;
    if (!provider || !hasJoined) return;
    const payload = {
      userId: localUser.userId,
      name: localUser.name,
      color: localUser.color,
      role: actualProjectRole,
      activeFileId,
      lineNumber: cursorPosition.lineNumber,
      column: cursorPosition.column,
      typingStatus: localTypingStatus,
      updatedAt: Date.now(),
    };
    latestPayloadRef.current = payload;
    provider.awareness.setLocalStateField('user', payload);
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
