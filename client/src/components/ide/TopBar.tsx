import {
  Headphones,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Search,
  Share2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CollaboratorRole } from '@devsync/shared';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getFilePath } from '@/utils/languageMeta';
import {
  describePeerActivity,
  getInitials,
  resolveOnlinePeers,
} from '@/utils/onlinePeers';

const ROLES: CollaboratorRole[] = ['owner', 'editor', 'viewer'];

export function TopBar() {
  const projectName = useWorkspaceStore((s) => s.projectName);
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const role = useWorkspaceStore((s) => s.role);
  const actualProjectRole = useWorkspaceStore((s) => s.actualProjectRole);
  const setRole = useWorkspaceStore((s) => s.setRole);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const hasJoined = useWorkspaceStore((s) => s.hasJoined);
  const onlinePeers = useWorkspaceStore((s) => s.onlinePeers);
  const cursorPosition = useWorkspaceStore((s) => s.cursorPosition);
  const localTypingStatus = useWorkspaceStore((s) => s.localTypingStatus);
  const isRunning = useWorkspaceStore((s) => s.isRunning);
  const runActiveFile = useWorkspaceStore((s) => s.runActiveFile);
  const setShareModalOpen = useWorkspaceStore((s) => s.setShareModalOpen);
  const setQuickOpenVisible = useWorkspaceStore((s) => s.setQuickOpenVisible);
  const setActivityTab = useWorkspaceStore((s) => s.setActivityTab);
  const activityTab = useWorkspaceStore((s) => s.activityTab);
  const sidebarOpen = useWorkspaceStore((s) => s.sidebarOpen);
  const voiceJoined = useWorkspaceStore((s) => s.voiceJoined);
  const voiceMuted = useWorkspaceStore((s) => s.voiceMuted);
  const voiceMutedByOwner = useWorkspaceStore((s) => s.voiceMutedByOwner);
  const voiceSpeaking = useWorkspaceStore((s) => s.voiceSpeaking);
  const voiceConnecting = useWorkspaceStore((s) => s.voiceConnecting);
  const voiceError = useWorkspaceStore((s) => s.voiceError);
  const voicePeers = useWorkspaceStore((s) => s.voicePeers);
  const voiceActions = useWorkspaceStore((s) => s.voiceActions);

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;
  const activePath = activeFileId ? getFilePath(activeFileId, files) : '';
  const isProjectOwner = actualProjectRole === 'owner';

  const resolvedPeers = resolveOnlinePeers({
    onlinePeers,
    localUser,
    hasJoined,
    role: actualProjectRole,
    activeFileId,
    cursorPosition,
    localTypingStatus,
  });

  const visibleAvatars = resolvedPeers.slice(0, 4);
  const overflowCount = Math.max(0, resolvedPeers.length - visibleAvatars.length);

  const focusCollaboratorsSidebar = () => {
    if (!sidebarOpen || activityTab !== 'collaborators') {
      setActivityTab('collaborators');
    }
  };

  return (
    <header className="w-full h-14 shrink-0 px-4 lg:px-6 border-b border-outline-variant bg-surface-container-lowest flex items-center justify-between gap-4 select-none z-20">
      {/* Left: Brand + Project + Active File Pill */}
      <div className="flex items-center gap-2 min-w-0">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-primary rounded shrink-0"
        >
          <span className="w-7 h-7 rounded-[6px] bg-primary text-on-primary inline-flex items-center justify-center">
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              sync_alt
            </span>
          </span>
          <span className="font-title text-[16px] leading-[24px] font-semibold text-on-surface hidden sm:inline">
            DevSync
          </span>
        </Link>

        <span className="text-outline-variant select-none hidden md:inline">/</span>
        <span className="font-stitch-body text-[13px] text-on-surface-variant truncate max-w-[140px] hidden md:inline">
          {projectName}
        </span>

        {activeFile && (
          <>
            <span className="text-outline-variant select-none hidden sm:inline">/</span>
            <span
              title={activePath || activeFile.name}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface border border-outline-variant font-stitch-mono text-[11px] leading-[16px] font-medium shrink-0"
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-primary"
                aria-hidden="true"
              />
              <span className="truncate max-w-[160px]">{activeFile.name}</span>
            </span>
          </>
        )}
      </div>

      {/* Right: Active Collaborators, IDE Actions & Workspace Exit */}
      <div className="flex items-center gap-2.5 shrink-0">
        {isProjectOwner ? (
          <div
            className="hidden xl:inline-flex items-center rounded-[6px] bg-surface-container-low border border-outline-variant p-0.5 text-[11px]"
            title="Preview workspace role permissions"
          >
            {ROLES.map((item) => {
              const active = role === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRole(item)}
                  className={`px-2 py-0.5 rounded-[4px] capitalize transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface-container-high text-primary font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="hidden xl:inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant text-[11px] font-medium capitalize text-on-surface-variant">
            {role}
          </span>
        )}

        {/* Active Collaborators Stack + Live Count */}
        <button
          type="button"
          onClick={focusCollaboratorsSidebar}
          title="View active collaborators"
          aria-label={`Active collaborators: ${resolvedPeers.length} live`}
          className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-[8px] hover:bg-surface-container transition-colors cursor-pointer"
        >
          <div className="flex -space-x-1.5">
            {visibleAvatars.map((peer) => {
              const info = describePeerActivity(peer, localUser.userId, files);
              return (
                <span
                  key={peer.userId}
                  title={`${peer.name} (${info.activityLabel.toLowerCase()}${
                    info.viewingFile ? ` · ${info.viewingFile.name}` : ''
                  })`}
                  style={
                    info.isSelf
                      ? { boxShadow: `0 0 0 1.5px ${peer.color}` }
                      : { borderColor: peer.color }
                  }
                  className={`w-7 h-7 rounded-full border inline-flex items-center justify-center font-stitch-label text-[11px] font-semibold ${
                    info.isSelf
                      ? 'bg-primary text-on-primary border-surface-container-lowest'
                      : info.isIdle
                        ? 'bg-surface-container text-on-surface-variant border-outline-variant'
                        : 'bg-surface-container-high text-on-surface border-outline-variant'
                  }`}
                >
                  {getInitials(peer.name)}
                </span>
              );
            })}
            {overflowCount > 0 && (
              <span className="w-7 h-7 rounded-full bg-surface-container text-on-surface-variant border border-outline-variant inline-flex items-center justify-center font-stitch-label text-[10px] font-semibold">
                +{overflowCount}
              </span>
            )}
          </div>
          <span className="font-stitch-label text-[11px] leading-[14px] font-semibold text-on-surface-variant ml-0.5 hidden sm:inline tabular-nums">
            {resolvedPeers.length} live
          </span>
        </button>

        <button
          type="button"
          onClick={() => setQuickOpenVisible(true)}
          title="Quick Open File (Ctrl+K)"
          className="h-8 w-8 inline-flex items-center justify-center rounded-[6px] border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          disabled={role === 'viewer' || !activeFileId || isRunning}
          onClick={() => runActiveFile()}
          className="h-8 px-3 inline-flex items-center gap-1.5 rounded-[6px] bg-primary hover:opacity-90 disabled:bg-surface-container-high disabled:text-outline disabled:opacity-50 disabled:cursor-not-allowed text-on-primary font-stitch-label text-[12px] font-semibold transition-opacity cursor-pointer"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>{isRunning ? 'Running...' : 'Run Code'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShareModalOpen(true)}
          className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-[6px] border border-outline-variant bg-surface-container-low hover:bg-surface-container text-on-surface font-stitch-label text-[12px] font-semibold transition-colors cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5 text-on-surface-variant" />
          <span className="hidden md:inline">Share</span>
        </button>

        {voiceJoined ? (
          <div className="inline-flex items-center gap-1 rounded-[6px] border border-outline-variant bg-surface-container-low px-1.5 py-0.5">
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
              className={`h-6 px-2 inline-flex items-center gap-1 rounded text-[11px] font-medium transition-colors ${
                voiceMutedByOwner
                  ? 'bg-error-container text-on-error-container cursor-not-allowed opacity-90'
                  : voiceMuted
                    ? 'bg-error-container/80 text-on-error-container cursor-pointer'
                    : voiceSpeaking
                      ? 'bg-success-container text-on-success-container cursor-pointer'
                      : 'bg-surface-container-high text-on-surface hover:bg-surface-container-highest cursor-pointer'
              }`}
            >
              {voiceMuted ? (
                <MicOff className="w-3 h-3" />
              ) : (
                <Mic className="w-3 h-3" />
              )}
              <span>
                {voiceMutedByOwner
                  ? 'Owner Muted'
                  : voiceMuted
                    ? 'Muted'
                    : voiceSpeaking
                      ? 'Speaking'
                      : 'Live'}
              </span>
            </button>
            <span className="px-1 text-[10px] font-stitch-mono text-on-surface-variant tabular-nums">
              {voicePeers.length || 1}
            </span>
            <button
              type="button"
              onClick={() => voiceActions?.leave()}
              title="Leave voice call"
              className="h-6 w-6 inline-flex items-center justify-center rounded text-error hover:bg-error-container/60 cursor-pointer"
            >
              <PhoneOff className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={voiceConnecting}
            onClick={() => void voiceActions?.join()}
            title={voiceError || 'Join real-time voice communication'}
            className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-[6px] border border-outline-variant bg-surface-container-low hover:bg-surface-container disabled:opacity-50 font-stitch-label text-[12px] font-semibold text-on-surface transition-colors cursor-pointer"
          >
            <Headphones className="w-3.5 h-3.5 text-success" />
            <span className="hidden md:inline">
              {voiceConnecting ? 'Connecting...' : 'Voice'}
            </span>
          </button>
        )}

        <Link
          to="/dashboard"
          className="h-8 inline-flex items-center gap-1 px-2.5 rounded-[6px] border border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-stitch-label text-[12px] font-semibold transition-colors"
        >
          <span
            className="material-symbols-outlined text-[16px]"
            aria-hidden="true"
          >
            arrow_back
          </span>
          <span className="hidden md:inline">Workspace</span>
        </Link>
      </div>
    </header>
  );
}
