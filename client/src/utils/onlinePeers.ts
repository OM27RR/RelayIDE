import type { CollaboratorRole, FileNode } from '@devsync/shared';
import type { OnlinePeer } from '@/stores/useWorkspaceStore';
import type { LocalCollabUser } from '@/utils/collabIdentity';

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Resolve the authoritative list of online collaborators from Yjs awareness.
 * Never falls back to offline/pending project collaborators; while Yjs awareness
 * is still connecting for a joined user, includes only the local user.
 */
export function resolveOnlinePeers(params: {
  onlinePeers: OnlinePeer[];
  localUser: LocalCollabUser;
  hasJoined: boolean;
  role: CollaboratorRole;
  activeFileId: string | null;
  cursorPosition: { lineNumber: number; column: number };
  localTypingStatus: 'idle' | 'typing';
}): OnlinePeer[] {
  const {
    onlinePeers,
    localUser,
    hasJoined,
    role,
    activeFileId,
    cursorPosition,
    localTypingStatus,
  } = params;

  const seenUserIds = new Set<string>();
  const deduped: OnlinePeer[] = [];

  for (const peer of onlinePeers) {
    if (!peer.name || seenUserIds.has(peer.userId)) continue;
    seenUserIds.add(peer.userId);
    deduped.push(peer);
  }

  if (hasJoined && !seenUserIds.has(localUser.userId)) {
    deduped.unshift({
      clientId: 0,
      userId: localUser.userId,
      name: localUser.name,
      color: localUser.color,
      role,
      activeFileId,
      lineNumber: cursorPosition.lineNumber,
      column: cursorPosition.column,
      typingStatus: localTypingStatus,
    });
  }

  return deduped.sort((a, b) => {
    if (a.userId === localUser.userId && b.userId !== localUser.userId) return -1;
    if (b.userId === localUser.userId && a.userId !== localUser.userId) return 1;
    const aTyping = a.typingStatus === 'typing' ? 1 : 0;
    const bTyping = b.typingStatus === 'typing' ? 1 : 0;
    if (aTyping !== bTyping) return bTyping - aTyping;
    return a.name.localeCompare(b.name);
  });
}

export function describePeerActivity(
  peer: OnlinePeer,
  localUserId: string,
  accessibleFiles: FileNode[],
): {
  isSelf: boolean;
  isTyping: boolean;
  isIdle: boolean;
  activityLabel: string;
  locationLabel: string;
  statusTag: string;
  viewingFile: FileNode | null;
} {
  const isSelf = peer.userId === localUserId;
  const viewingFile = peer.activeFileId
    ? accessibleFiles.find((f) => f.id === peer.activeFileId) ?? null
    : null;
  const isRemoved = Boolean(viewingFile?.removedUserIds?.includes(peer.userId));
  const isTyping = peer.typingStatus === 'typing';
  const isIdle = !viewingFile && !isTyping;

  const activityLabel = isRemoved
    ? 'Restricted'
    : isTyping
      ? 'Editing'
      : peer.role === 'viewer'
        ? viewingFile
          ? 'Viewing'
          : 'Idle'
        : viewingFile
          ? 'Editing'
          : 'Idle';

  const locationLabel = isRemoved
    ? 'Removed from file'
    : viewingFile
      ? peer.lineNumber
        ? `${viewingFile.name} :${peer.lineNumber}`
        : viewingFile.name
      : 'In workspace';

  const statusTag = isSelf
    ? peer.role === 'owner'
      ? 'You / Host'
      : peer.role === 'viewer'
        ? 'You / Viewer'
        : 'You'
    : isIdle
      ? 'Idle'
      : 'Live';

  return {
    isSelf,
    isTyping,
    isIdle,
    activityLabel,
    locationLabel,
    statusTag,
    viewingFile,
  };
}
