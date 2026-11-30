import { useState } from 'react';
import { RotateCcw, UserMinus, UserPlus, X } from 'lucide-react';
import type { CollaboratorRole } from '@devsync/shared';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function ShareModal() {
  const shareModalOpen = useWorkspaceStore((s) => s.shareModalOpen);
  const setShareModalOpen = useWorkspaceStore((s) => s.setShareModalOpen);
  const collaborators = useWorkspaceStore((s) => s.collaborators);
  const onlinePeers = useWorkspaceStore((s) => s.onlinePeers);
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const projectName = useWorkspaceStore((s) => s.projectName);
  const role = useWorkspaceStore((s) => s.role);
  const inviteCollaborator = useWorkspaceStore((s) => s.inviteCollaborator);
  const removeMemberFromFile = useWorkspaceStore((s) => s.removeMemberFromFile);
  const restoreMemberToFile = useWorkspaceStore((s) => s.restoreMemberToFile);
  const claimFileOwnership = useWorkspaceStore((s) => s.claimFileOwnership);

  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CollaboratorRole>('editor');

  if (!shareModalOpen) return null;

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;
  const isFileOwner = Boolean(
    activeFile && activeFile.ownerId === localUser.userId,
  );

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    inviteCollaborator(email, inviteRole);
    setEmail('');
  };

  return (
    <div
      onClick={() => setShareModalOpen(false)}
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg border border-[#1F242D] bg-[#111318] shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[#1F242D] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-medium text-[#E6EDF3]">
              {activeFile ? `Members of ${activeFile.name}` : `Share "${projectName}"`}
            </h2>
            {activeFile && (
              <p className="text-[11px] text-[#7D8590]">
                {activeFile.ownerName
                  ? `Owner: ${activeFile.ownerName}`
                  : 'Legacy file without owner'}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShareModalOpen(false)}
            className="text-[#7D8590] hover:text-[#E6EDF3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {activeFile && !activeFile.ownerId && (
            <div className="p-2.5 rounded bg-[#0D0F12] border border-[#1F242D] flex items-center justify-between text-xs">
              <span className="text-[#8B949E]">Claim file ownership to manage members</span>
              <button
                type="button"
                onClick={() => claimFileOwnership(activeFile.id)}
                className="px-2.5 py-1 rounded bg-[#6366F1] hover:bg-[#5558E6] text-[11px] font-medium text-white cursor-pointer"
              >
                Claim Owner
              </button>
            </div>
          )}

          {(isFileOwner || (!activeFile && role === 'owner')) && (
            <form onSubmit={handleInvite} className="flex gap-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@example.com"
                className="flex-1 px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#1F242D] focus:border-[#6366F1] text-xs text-[#E6EDF3] outline-none"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as CollaboratorRole)}
                className="px-2 py-1.5 rounded bg-[#0D0F12] border border-[#1F242D] text-xs text-[#E6EDF3] outline-none"
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded bg-[#6366F1] hover:bg-[#5558E6] text-xs font-medium text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Invite
              </button>
            </form>
          )}

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {onlinePeers.length > 0
              ? onlinePeers.map((peer) => {
                  const isPeerOwner =
                    activeFile && activeFile.ownerId === peer.userId;
                  const isRemoved = Boolean(
                    activeFile?.removedUserIds?.includes(peer.userId),
                  );
                  const canRemove =
                    Boolean(activeFile) &&
                    isFileOwner &&
                    peer.userId !== localUser.userId &&
                    !isRemoved;

                  return (
                    <div
                      key={peer.clientId}
                      className="px-2.5 py-2 rounded bg-[#0D0F12] border border-[#1F242D] flex items-center justify-between text-xs gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: peer.color }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[#E6EDF3] font-medium truncate">
                              {peer.name}
                              {peer.userId === localUser.userId ? ' (you)' : ''}
                            </span>
                            <span
                              className={`text-[10px] font-mono ${
                                peer.typingStatus === 'typing'
                                  ? 'text-emerald-400'
                                  : 'text-[#6E7681]'
                              }`}
                            >
                              · {peer.typingStatus === 'typing' ? 'typing...' : 'idle'}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-[#7D8590] truncate">
                            {isRemoved
                              ? 'Removed from this file'
                              : peer.lineNumber
                                ? `Ln ${peer.lineNumber}, Col ${peer.column ?? 1}`
                                : 'Connected'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] ${
                            isPeerOwner
                              ? 'bg-[#6366F1]/20 text-[#A5B4FC]'
                              : 'bg-[#1F242D] text-[#C9D1D9]'
                          }`}
                        >
                          {activeFile
                            ? isPeerOwner
                              ? 'Owner'
                              : 'Member'
                            : peer.role}
                        </span>

                        {canRemove && activeFile && (
                          <button
                            type="button"
                            onClick={() =>
                              removeMemberFromFile(activeFile.id, peer.userId)
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <UserMinus className="w-3 h-3" />
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              : collaborators.map((c) => (
                  <div
                    key={c.userId}
                    className="px-2.5 py-2 rounded bg-[#0D0F12] border border-[#1F242D] flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-[#E6EDF3] font-medium truncate">{c.name}</div>
                      <div className="text-[11px] text-[#7D8590] truncate">{c.email}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-[#1F242D] capitalize text-[11px] text-[#C9D1D9]">
                      {c.role}
                    </span>
                  </div>
                ))}

            {activeFile &&
              isFileOwner &&
              (activeFile.removedUserIds?.length ?? 0) > 0 && (
                <div className="pt-2 border-t border-[#1F242D] space-y-1.5">
                  <div className="text-[10px] font-semibold tracking-wider text-[#7D8590]">
                    REMOVED MEMBERS
                  </div>
                  {activeFile.removedUserIds!.map((removedId) => {
                    const matched = onlinePeers.find((p) => p.userId === removedId);
                    return (
                      <div
                        key={removedId}
                        className="px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#1F242D] flex items-center justify-between text-xs"
                      >
                        <span className="text-[#8B949E] truncate">
                          {matched?.name || removedId}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            restoreMemberToFile(activeFile.id, removedId)
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#161920] border border-[#1F242D] text-[11px] text-[#C9D1D9] hover:text-white cursor-pointer"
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
        </div>
      </div>
    </div>
  );
}
