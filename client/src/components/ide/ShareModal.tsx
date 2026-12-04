import { useState } from 'react';
import {
  Check,
  Copy,
  RotateCcw,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type { CollaboratorRole } from '@devsync/shared';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getStoredAuthEmail } from '@/utils/apiClient';
import { describePeerActivity, resolveOnlinePeers } from '@/utils/onlinePeers';

export function ShareModal() {
  const shareModalOpen = useWorkspaceStore((s) => s.shareModalOpen);
  const setShareModalOpen = useWorkspaceStore((s) => s.setShareModalOpen);
  const projectId = useWorkspaceStore((s) => s.projectId);
  const collaborators = useWorkspaceStore((s) => s.collaborators);
  const onlinePeers = useWorkspaceStore((s) => s.onlinePeers);
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const hasJoined = useWorkspaceStore((s) => s.hasJoined);
  const cursorPosition = useWorkspaceStore((s) => s.cursorPosition);
  const localTypingStatus = useWorkspaceStore((s) => s.localTypingStatus);
  const projectName = useWorkspaceStore((s) => s.projectName);
  const role = useWorkspaceStore((s) => s.role);
  const actualProjectRole = useWorkspaceStore((s) => s.actualProjectRole);
  const inviteCollaborator = useWorkspaceStore((s) => s.inviteCollaborator);
  const updateCollaboratorRole = useWorkspaceStore(
    (s) => s.updateCollaboratorRole,
  );
  const removeProjectCollaborator = useWorkspaceStore(
    (s) => s.removeProjectCollaborator,
  );
  const removeMemberFromFile = useWorkspaceStore((s) => s.removeMemberFromFile);
  const restoreMemberToFile = useWorkspaceStore((s) => s.restoreMemberToFile);
  const claimFileOwnership = useWorkspaceStore((s) => s.claimFileOwnership);

  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CollaboratorRole>('editor');
  const [inviting, setInviting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!shareModalOpen) return null;

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;
  const isFileOwner = Boolean(
    activeFile &&
      role !== 'viewer' &&
      (role === 'owner' || activeFile.ownerId === localUser.userId),
  );
  const canInvite = actualProjectRole === 'owner';
  const signedInEmail = getStoredAuthEmail();

  const resolvedOnlinePeers = resolveOnlinePeers({
    onlinePeers,
    localUser,
    hasJoined,
    role: actualProjectRole,
    activeFileId,
    cursorPosition,
    localTypingStatus,
  });

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim();
    if (!clean || inviting) return;
    setInviting(true);
    setFeedback(null);
    const res = await inviteCollaborator(clean, inviteRole);
    setInviting(false);
    if (res.ok) {
      setEmail('');
      setFeedback({
        type: 'success',
        message: `Invite sent to ${clean} as ${inviteRole}. The shared project will be created for them once they accept the popup.`,
      });
    } else {
      setFeedback({
        type: 'error',
        message: res.error || 'Failed to invite collaborator.',
      });
    }
  };

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}/workspace/${encodeURIComponent(projectId)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div
      onClick={() => setShareModalOpen(false)}
      className="fixed inset-0 z-50 bg-[#17181B]/70 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg border border-[#3C4043] bg-[#28292C] shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[#3C4043] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-[#E8EAED]">
              {`Share "${projectName}"`}
            </h2>
            {activeFile && (
              <p className="text-[11px] text-[#BDC1C6]">
                {activeFile.ownerName
                  ? `${activeFile.name} · Owner: ${activeFile.ownerName}`
                  : `${activeFile.name} · Legacy file without owner`}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShareModalOpen(false)}
            className="text-[#9AA0A6] hover:text-[#E8EAED] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {activeFile && !activeFile.ownerId && (
            <div className="p-2.5 rounded bg-[#202124] border border-[#3C4043] flex items-center justify-between text-xs">
              <span className="text-[#BDC1C6]">
                Claim file ownership to manage file members
              </span>
              <button
                type="button"
                onClick={() => claimFileOwnership(activeFile.id)}
                className="px-2.5 py-1 rounded bg-[#F1F3F4] hover:opacity-90 text-[11px] font-medium text-[#202124] cursor-pointer"
              >
                Claim Owner
              </button>
            </div>
          )}

          {canInvite ? (
            <form onSubmit={(e) => void handleInvite(e)} className="flex gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@example.com"
                autoComplete="email"
                className="flex-1 px-2.5 py-1.5 rounded bg-[#202124] border border-[#3C4043] focus:border-[#F1F3F4] text-xs text-[#E8EAED] placeholder:text-[#9AA0A6] outline-none"
              />
              <select
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(e.target.value as CollaboratorRole)
                }
                className="px-2 py-1.5 rounded bg-[#202124] border border-[#3C4043] text-xs text-[#E8EAED] outline-none"
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="submit"
                disabled={inviting || !email.trim()}
                className="px-3 py-1.5 rounded bg-[#F1F3F4] hover:opacity-90 disabled:opacity-50 text-xs font-medium text-[#202124] inline-flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {inviting ? 'Inviting...' : 'Invite'}
              </button>
            </form>
          ) : (
            <div className="px-3 py-2 rounded bg-[#202124] border border-[#3C4043] text-[11px] text-[#9AA0A6]">
              Only the project owner can send invitations
              {signedInEmail ? ` (signed in as ${signedInEmail})` : ''}.
            </div>
          )}

          {feedback && (
            <div
              className={`px-3 py-2 rounded border text-[11px] ${
                feedback.type === 'success'
                  ? 'bg-[#1D3B2A]/60 border-[#81C995]/40 text-[#A8DAB5]'
                  : 'bg-[#5C1B18]/60 border-[#F28B82]/40 text-[#FAD2CF]'
              }`}
            >
              {feedback.message}
            </div>
          )}

          <div className="space-y-3 max-h-72 overflow-y-auto">
            {resolvedOnlinePeers.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold tracking-wider text-[#9AA0A6]">
                  ONLINE IN WORKSPACE ({resolvedOnlinePeers.length})
                </div>
                {resolvedOnlinePeers.map((peer) => {
                  const info = describePeerActivity(peer, localUser.userId, files);
                  const isPeerOwner =
                    activeFile && activeFile.ownerId === peer.userId;
                  const isRemoved = Boolean(
                    activeFile?.removedUserIds?.includes(peer.userId),
                  );
                  const canRemove =
                    Boolean(activeFile) &&
                    isFileOwner &&
                    !info.isSelf &&
                    !isRemoved;

                  return (
                    <div
                      key={peer.userId}
                      className="px-2.5 py-2 rounded bg-[#202124] border border-[#3C4043] flex items-center justify-between text-xs gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: peer.color }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[#E8EAED] font-medium truncate">
                              {peer.name}
                              {info.isSelf ? ' (you)' : ''}
                            </span>
                            <span
                              className={`text-[10px] font-mono ${
                                info.isTyping
                                  ? 'text-[#5BB974]'
                                  : 'text-[#9AA0A6]'
                              }`}
                            >
                              · {info.isTyping ? 'typing...' : info.activityLabel.toLowerCase()}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#9AA0A6] truncate">
                            {info.locationLabel}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded capitalize text-[11px] ${
                            peer.role === 'owner'
                              ? 'bg-[#35363A] text-[#F1F3F4] font-medium'
                              : 'bg-[#303134] text-[#BDC1C6]'
                          }`}
                        >
                          {peer.role}
                        </span>
                        {isPeerOwner && activeFile && (
                          <span className="px-1.5 py-0.5 rounded bg-[#28292C] border border-[#3C4043] text-[10px] text-[#9AA0A6]">
                            File Owner
                          </span>
                        )}

                        {canRemove && activeFile && (
                          <button
                            type="button"
                            onClick={() =>
                              removeMemberFromFile(activeFile.id, peer.userId)
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#5C1B18]/70 border border-[#F28B82]/30 text-[11px] text-[#FAD2CF] hover:bg-[#5C1B18] cursor-pointer"
                          >
                            <UserMinus className="w-3 h-3" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold tracking-wider text-[#9AA0A6]">
                PROJECT COLLABORATORS & INVITES ({collaborators.length})
              </div>
              {collaborators.map((c) => {
                const isSelf = c.userId === localUser.userId;
                const isProjectOwner = c.role === 'owner';
                return (
                  <div
                    key={c.userId || c.email}
                    className="px-2.5 py-2 rounded bg-[#202124] border border-[#3C4043] flex items-center justify-between text-xs gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        style={{ backgroundColor: c.avatarColor || '#6366F1' }}
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[#E8EAED] font-medium truncate">
                          <span className="truncate">
                            {c.name}
                            {isSelf ? ' (you)' : ''}
                          </span>
                          {c.status === 'pending' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#423214] text-[#FBBF24] text-[10px] font-medium shrink-0">
                              Pending
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#9AA0A6] truncate">
                          {c.email}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {actualProjectRole === 'owner' && !isProjectOwner ? (
                        <>
                          <select
                            value={c.role}
                            onChange={(e) =>
                              void updateCollaboratorRole(
                                c.email || c.userId,
                                e.target.value as CollaboratorRole,
                              )
                            }
                            className="px-1.5 py-0.5 rounded bg-[#28292C] border border-[#3C4043] text-[11px] text-[#E8EAED] outline-none cursor-pointer"
                          >
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                          <button
                            type="button"
                            title="Revoke access"
                            onClick={() =>
                              void removeProjectCollaborator(c.email || c.userId)
                            }
                            className="p-1 rounded text-[#9AA0A6] hover:text-[#F28B82] hover:bg-[#5C1B18]/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-[#303134] capitalize text-[11px] text-[#BDC1C6]">
                          {c.role}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {activeFile &&
              isFileOwner &&
              (activeFile.removedUserIds?.length ?? 0) > 0 && (
                <div className="pt-2 border-t border-[#3C4043] space-y-1.5">
                  <div className="text-[10px] font-semibold tracking-wider text-[#9AA0A6]">
                    REMOVED FROM {activeFile.name.toUpperCase()}
                  </div>
                  {activeFile.removedUserIds!.map((removedId) => {
                    const matched = onlinePeers.find(
                      (p) => p.userId === removedId,
                    );
                    return (
                      <div
                        key={removedId}
                        className="px-2.5 py-1.5 rounded bg-[#202124] border border-[#3C4043] flex items-center justify-between text-xs"
                      >
                        <span className="text-[#BDC1C6] truncate">
                          {matched?.name || removedId}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            restoreMemberToFile(activeFile.id, removedId)
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2D2E31] border border-[#3C4043] text-[11px] text-[#E8EAED] hover:bg-[#35363A] cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
          </div>

          <div className="pt-2 border-t border-[#3C4043] flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#9AA0A6] truncate">
              Invited users also see this project on their Dashboard
            </span>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#202124] hover:bg-[#303134] border border-[#3C4043] text-[11px] text-[#E8EAED] cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3 h-3 text-[#81C995]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
