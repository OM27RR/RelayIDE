import { Headphones, Mic, MicOff, PhoneOff, RotateCcw, UserMinus } from 'lucide-react';
import { isNodeVisibleToUser, useWorkspaceStore } from '@/stores/useWorkspaceStore';
import {
  describePeerActivity,
  getInitials,
  resolveOnlinePeers,
} from '@/utils/onlinePeers';

interface ActiveUsersPanelProps {
  /** Compact mode renders inside the Explorer split; full mode renders in the Collaborators tab. */
  compact?: boolean;
}

export function ActiveUsersPanel({ compact = false }: ActiveUsersPanelProps) {
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const hasJoined = useWorkspaceStore((s) => s.hasJoined);
  const onlinePeers = useWorkspaceStore((s) => s.onlinePeers);
  const collaborators = useWorkspaceStore((s) => s.collaborators);
  const role = useWorkspaceStore((s) => s.role);
  const actualProjectRole = useWorkspaceStore((s) => s.actualProjectRole);
  const cursorPosition = useWorkspaceStore((s) => s.cursorPosition);
  const localTypingStatus = useWorkspaceStore((s) => s.localTypingStatus);
  const workspaceCollabStatus = useWorkspaceStore((s) => s.workspaceCollabStatus);
  const syncLatencyMs = useWorkspaceStore((s) => s.syncLatencyMs);
  const openFile = useWorkspaceStore((s) => s.openFile);
  const setShareModalOpen = useWorkspaceStore((s) => s.setShareModalOpen);
  const removeMemberFromFile = useWorkspaceStore((s) => s.removeMemberFromFile);
  const restoreMemberToFile = useWorkspaceStore((s) => s.restoreMemberToFile);
  const claimFileOwnership = useWorkspaceStore((s) => s.claimFileOwnership);
  const voiceJoined = useWorkspaceStore((s) => s.voiceJoined);
  const voiceMuted = useWorkspaceStore((s) => s.voiceMuted);
  const voiceMutedByOwner = useWorkspaceStore((s) => s.voiceMutedByOwner);
  const voiceConnecting = useWorkspaceStore((s) => s.voiceConnecting);
  const voiceError = useWorkspaceStore((s) => s.voiceError);
  const voicePeers = useWorkspaceStore((s) => s.voicePeers);
  const voiceActions = useWorkspaceStore((s) => s.voiceActions);

  const accessibleFiles = files.filter((f) =>
    isNodeVisibleToUser(f, localUser.userId),
  );
  const activeFile = accessibleFiles.find((f) => f.id === activeFileId) ?? null;
  const isActiveFileOwner = Boolean(
    activeFile &&
      role !== 'viewer' &&
      (role === 'owner' || activeFile.ownerId === localUser.userId),
  );

  const resolvedPeers = resolveOnlinePeers({
    onlinePeers,
    localUser,
    hasJoined,
    role: actualProjectRole,
    activeFileId,
    cursorPosition,
    localTypingStatus,
  });

  const onlineUserIds = new Set(resolvedPeers.map((p) => p.userId));
  const offlineCollaborators = collaborators.filter(
    (c) => !onlineUserIds.has(c.userId),
  );

  const syncText =
    workspaceCollabStatus === 'connected'
      ? 'Sync: Live'
      : workspaceCollabStatus === 'connecting'
        ? 'Sync: Connecting...'
        : 'Sync: Offline';

  const syncDotClass =
    workspaceCollabStatus === 'connected'
      ? 'bg-success'
      : workspaceCollabStatus === 'connecting'
        ? 'bg-tertiary'
        : 'bg-error';

  return (
    <div className="flex flex-col h-full min-h-0 justify-between">
      <div className="flex-1 min-h-0 flex flex-col">
        {/* Sidebar Header */}
        <div
          className={`${
            compact ? 'px-3 py-2 border-t border-outline-variant' : 'h-10 px-3 border-b border-outline-variant'
          } flex items-center justify-between shrink-0`}
        >
          <span className="font-stitch-label text-[12px] leading-[16px] tracking-[0.06em] font-semibold text-on-surface-variant uppercase">
            Active users
          </span>
          <span
            role="status"
            aria-label={`${resolvedPeers.length} online collaborators`}
            className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-surface-container-high text-on-surface border border-outline-variant font-stitch-label text-[11px] leading-[14px] font-semibold tabular-nums"
          >
            {resolvedPeers.length}
          </span>
        </div>

        {!compact && (
          <>
            {/* Real-time Voice Channel */}
            <div className="px-3 py-2.5 border-b border-outline-variant bg-surface-container-lowest/60 space-y-2 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-on-surface">
                  <Headphones className="w-3.5 h-3.5 text-success" />
                  <span>Voice Channel</span>
                </div>
                {voiceJoined ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={voiceMutedByOwner}
                      onClick={() => voiceActions?.toggleMute()}
                      title={
                        voiceMutedByOwner
                          ? 'Muted by project owner — only the owner can unmute you'
                          : voiceMuted
                            ? 'Unmute microphone'
                            : 'Mute microphone'
                      }
                      className={`px-2 py-0.5 rounded border text-[10px] ${
                        voiceMutedByOwner
                          ? 'bg-error-container/70 border-error/40 text-on-error-container cursor-not-allowed'
                          : 'bg-surface-container-lowest border-outline-variant text-on-surface hover:bg-surface-container-high cursor-pointer'
                      }`}
                    >
                      {voiceMutedByOwner
                        ? 'Owner Muted'
                        : voiceMuted
                          ? 'Unmute'
                          : 'Mute'}
                    </button>
                    <button
                      type="button"
                      onClick={() => voiceActions?.leave()}
                      className="p-1 rounded bg-error-container/70 text-on-error-container hover:bg-error-container cursor-pointer"
                      title="Leave voice call"
                    >
                      <PhoneOff className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={voiceConnecting}
                    onClick={() => void voiceActions?.join()}
                    className="px-2.5 py-1 rounded bg-primary hover:opacity-90 disabled:opacity-50 text-[10px] font-semibold text-on-primary cursor-pointer"
                  >
                    {voiceConnecting ? 'Connecting...' : 'Join Voice'}
                  </button>
                )}
              </div>

              {voiceError && (
                <div className="text-[10px] text-error">{voiceError}</div>
              )}

              {voicePeers.length > 0 && (
                <div className="space-y-1">
                  {voicePeers.map((vp) => {
                    const canModeratePeer =
                      actualProjectRole === 'owner' &&
                      vp.userId !== localUser.userId;
                    return (
                      <div
                        key={vp.userId}
                        className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-surface-container-lowest border border-outline-variant gap-1.5"
                      >
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span
                            style={{ backgroundColor: vp.color }}
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              vp.speaking ? 'ring-2 ring-success' : ''
                            }`}
                          />
                          <span className="text-on-surface truncate">
                            {vp.name}
                            {vp.userId === localUser.userId ? ' (you)' : ''}
                          </span>
                          {vp.isOwner && (
                            <span className="px-1 py-0.2 rounded bg-surface-container-high text-[9px] text-primary shrink-0">
                              Owner
                            </span>
                          )}
                        </span>

                        <span className="flex items-center gap-1 shrink-0">
                          {vp.mutedByOwner && (
                            <span
                              title="Muted by project owner"
                              className="text-[9px] text-error"
                            >
                              Locked
                            </span>
                          )}
                          {canModeratePeer ? (
                            <button
                              type="button"
                              onClick={() =>
                                voiceActions?.moderateMute(vp.userId, !vp.muted)
                              }
                              title={
                                vp.muted
                                  ? `Unmute ${vp.name}`
                                  : `Mute ${vp.name} (owner)`
                              }
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${
                                vp.muted
                                  ? 'bg-error-container/70 text-on-error-container hover:bg-error-container'
                                  : 'bg-secondary-container text-secondary hover:text-error hover:bg-error-container/40'
                              }`}
                            >
                              {vp.muted ? (
                                <MicOff className="w-3 h-3" />
                              ) : (
                                <Mic
                                  className={`w-3 h-3 ${
                                    vp.speaking ? 'text-success' : ''
                                  }`}
                                />
                              )}
                              <span>{vp.muted ? 'Unmute' : 'Mute'}</span>
                            </button>
                          ) : vp.muted ? (
                            <MicOff className="w-3 h-3 text-error shrink-0" />
                          ) : (
                            <Mic
                              className={`w-3 h-3 shrink-0 ${
                                vp.speaking ? 'text-success' : 'text-outline'
                              }`}
                            />
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {activeFile && (
              <div className="px-3 py-2 border-b border-outline-variant bg-surface-container-lowest flex items-center justify-between gap-2 text-[11px] shrink-0">
                <div className="min-w-0">
                  <div className="font-stitch-mono text-on-surface truncate">
                    {activeFile.name}
                  </div>
                  <div className="text-outline truncate">
                    {activeFile.ownerName
                      ? `Owner: ${activeFile.ownerName}`
                      : 'No owner assigned'}
                  </div>
                </div>
                {!activeFile.ownerId && role !== 'viewer' && (
                  <button
                    type="button"
                    onClick={() => claimFileOwnership(activeFile.id)}
                    className="px-2 py-0.5 rounded bg-primary hover:opacity-90 text-[10px] font-semibold text-on-primary shrink-0 cursor-pointer"
                  >
                    Claim Owner
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {/* Active Collaborator Cards */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
          <ul
            className="flex flex-col gap-2"
            aria-label="Active users in workspace"
          >
            {resolvedPeers.map((peer) => {
              const info = describePeerActivity(
                peer,
                localUser.userId,
                accessibleFiles,
              );
              const isPeerOwner =
                activeFile && activeFile.ownerId === peer.userId;
              const isRemoved = Boolean(
                activeFile?.removedUserIds?.includes(peer.userId),
              );
              const canRemove =
                !compact &&
                Boolean(activeFile) &&
                isActiveFileOwner &&
                !info.isSelf &&
                !isRemoved;

              return (
                <li
                  key={peer.userId}
                  onClick={() => {
                    if (info.viewingFile && info.viewingFile.id !== activeFileId) {
                      openFile(info.viewingFile.id);
                    }
                  }}
                  title={
                    info.viewingFile && info.viewingFile.id !== activeFileId
                      ? `Open ${info.viewingFile.name}`
                      : undefined
                  }
                  className={`rounded-[8px] bg-surface-container-lowest border border-outline-variant p-3 flex items-start justify-between gap-2 transition-colors duration-150 ${
                    info.viewingFile && info.viewingFile.id !== activeFileId
                      ? 'hover:border-outline cursor-pointer'
                      : ''
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span
                      style={
                        info.isSelf
                          ? { boxShadow: `0 0 0 2px ${peer.color}` }
                          : {
                              backgroundColor: `${peer.color}26`,
                              borderColor: `${peer.color}80`,
                              color: '#F1F3F4',
                            }
                      }
                      className={`w-8 h-8 rounded-full inline-flex items-center justify-center font-stitch-label text-[11px] font-semibold shrink-0 border ${
                        info.isSelf
                          ? 'bg-primary text-on-primary border-transparent'
                          : 'bg-surface-container-high text-on-surface border-outline-variant'
                      }`}
                    >
                      {getInitials(peer.name)}
                    </span>

                    <div className="flex flex-col gap-0.5 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-stitch-label text-[12px] leading-[16px] font-semibold text-on-surface truncate">
                          {peer.name}
                        </span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            info.isTyping
                              ? 'bg-success'
                              : info.isIdle
                                ? 'bg-outline'
                                : 'bg-primary'
                          }`}
                          aria-hidden="true"
                        />
                      </div>

                      <span className="font-stitch-body text-[12px] leading-[17px] text-on-surface-variant">
                        {info.activityLabel}
                        {info.isTyping && (
                          <span className="ml-1 text-success font-stitch-mono text-[10px]">
                            · typing
                          </span>
                        )}
                      </span>

                      <span className="font-stitch-mono text-[11px] leading-[16px] text-outline truncate">
                        {info.locationLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`font-stitch-label text-[11px] leading-[14px] font-semibold shrink-0 ${
                        info.isSelf
                          ? 'text-primary'
                          : info.isTyping
                            ? 'text-success'
                            : info.isIdle
                              ? 'text-outline'
                              : 'text-secondary'
                      }`}
                    >
                      {info.statusTag}
                    </span>

                    {!compact && isPeerOwner && activeFile && (
                      <span
                        title="Created this file"
                        className="px-1.5 py-0.5 rounded bg-surface-container border border-outline-variant text-[9px] text-outline"
                      >
                        Author
                      </span>
                    )}

                    {canRemove && activeFile && (
                      <button
                        type="button"
                        title={`Remove ${peer.name} from ${activeFile.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeMemberFromFile(activeFile.id, peer.userId);
                        }}
                        className="p-1 rounded text-outline hover:text-error hover:bg-error-container/40 transition-colors cursor-pointer"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {!compact && offlineCollaborators.length > 0 && (
            <div className="pt-2 border-t border-outline-variant space-y-1.5">
              <div className="font-stitch-label text-[10px] tracking-wider font-semibold text-outline uppercase px-0.5">
                Offline members ({offlineCollaborators.length})
              </div>
              {offlineCollaborators.map((c) => (
                <div
                  key={c.userId || c.email}
                  className="px-2.5 py-2 rounded-[8px] bg-surface-container-lowest/60 border border-outline-variant/70 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant inline-flex items-center justify-center font-stitch-label text-[10px] font-semibold shrink-0">
                      {getInitials(c.name)}
                    </span>
                    <div className="min-w-0">
                      <div className="font-stitch-label text-[11px] font-semibold text-on-surface-variant truncate">
                        {c.name}
                      </div>
                      <div className="font-stitch-mono text-[10px] text-outline truncate">
                        {c.email}
                      </div>
                    </div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-secondary-container text-[10px] capitalize text-outline shrink-0">
                    {c.status === 'pending' ? 'Pending' : c.role}
                  </span>
                </div>
              ))}
            </div>
          )}

          {!compact &&
            activeFile &&
            isActiveFileOwner &&
            (activeFile.removedUserIds?.length ?? 0) > 0 && (
              <div className="pt-2 border-t border-outline-variant space-y-1.5">
                <div className="font-stitch-label text-[10px] tracking-wider font-semibold text-outline uppercase px-0.5">
                  Removed from {activeFile.name}
                </div>
                {activeFile.removedUserIds!.map((removedId) => {
                  const matched = resolvedPeers.find(
                    (p) => p.userId === removedId,
                  );
                  const label = matched?.name || removedId;
                  return (
                    <div
                      key={removedId}
                      className="px-2.5 py-1.5 rounded bg-surface-container-lowest border border-outline-variant flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-on-surface-variant truncate">
                        {label}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          restoreMemberToFile(activeFile.id, removedId)
                        }
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-surface-container border border-outline-variant text-[10px] text-on-surface hover:bg-surface-container-high cursor-pointer"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                        Restore
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
        </div>
      </div>

      {/* Sidebar Bottom Action & Sync Footer */}
      <div className="p-3 border-t border-outline-variant flex flex-col gap-2 shrink-0 bg-surface-container-low">
        <button
          type="button"
          onClick={() => setShareModalOpen(true)}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-[8px] bg-surface-container-high text-on-surface border border-outline-variant font-stitch-label text-[12px] font-semibold hover:bg-surface-container-highest focus-visible:outline-2 focus-visible:outline-primary transition-colors duration-150 cursor-pointer"
        >
          <span
            className="material-symbols-outlined text-[16px]"
            aria-hidden="true"
          >
            person_add
          </span>
          <span>Invite collaborator</span>
        </button>

        <div className="flex items-center justify-between text-outline px-1 font-stitch-mono text-[11px] leading-[16px]">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${syncDotClass}`}
              aria-hidden="true"
            />
            <span>{syncText}</span>
          </span>
          <span className="tabular-nums">
            {syncLatencyMs !== null ? `${syncLatencyMs}ms` : '--'}
          </span>
        </div>
      </div>
    </div>
  );
}
