import {
  ArrowLeft,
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

const ROLES: CollaboratorRole[] = ['owner', 'editor', 'viewer'];

function getInitials(name: string): string {
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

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
  const isRunning = useWorkspaceStore((s) => s.isRunning);
  const runActiveFile = useWorkspaceStore((s) => s.runActiveFile);
  const setShareModalOpen = useWorkspaceStore((s) => s.setShareModalOpen);
  const setQuickOpenVisible = useWorkspaceStore((s) => s.setQuickOpenVisible);
  const setIdentityPromptOpen = useWorkspaceStore((s) => s.setIdentityPromptOpen);
  const voiceJoined = useWorkspaceStore((s) => s.voiceJoined);
  const voiceMuted = useWorkspaceStore((s) => s.voiceMuted);
  const voiceMutedByOwner = useWorkspaceStore((s) => s.voiceMutedByOwner);
  const voiceSpeaking = useWorkspaceStore((s) => s.voiceSpeaking);
  const voiceConnecting = useWorkspaceStore((s) => s.voiceConnecting);
  const voiceError = useWorkspaceStore((s) => s.voiceError);
  const voicePeers = useWorkspaceStore((s) => s.voicePeers);
  const voiceActions = useWorkspaceStore((s) => s.voiceActions);

  const activePath = activeFileId ? getFilePath(activeFileId, files) : '';

  const rawAvatars =
    onlinePeers.length > 0
      ? onlinePeers
      : hasJoined
        ? [
            {
              clientId: 0,
              userId: localUser.userId,
              name: localUser.name,
              color: localUser.color,
              role,
              activeFileId,
            },
          ]
        : [];

  const seenUserIds = new Set<string>();
  const avatarList = rawAvatars.filter((peer) => {
    if (seenUserIds.has(peer.userId)) return false;
    seenUserIds.add(peer.userId);
    return true;
  });

  const isProjectOwner = actualProjectRole === 'owner';

  return (
    <header className="h-11 shrink-0 border-b border-[#2C3342] bg-[#10131A] px-3 flex items-center justify-between gap-3 select-none">
      <div className="flex items-center gap-2.5 min-w-0 text-xs">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-[#CBD5E1] hover:text-[#FFFFFF] transition-colors shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Dashboard</span>
        </Link>

        <span className="text-[#475569]">/</span>
        <span className="font-semibold text-[#FFFFFF] truncate">{projectName}</span>

        {activePath && (
          <>
            <span className="text-[#64748B]">/</span>
            <span className="font-mono text-[#E2E8F0] truncate">{activePath}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {isProjectOwner ? (
          <div
            className="hidden sm:inline-flex items-center rounded-md bg-[#171C26] border border-[#2E3646] p-0.5 text-[11px]"
            title="Preview workspace role permissions"
          >
            {ROLES.map((item) => {
              const active = role === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRole(item)}
                  className={`px-2 py-0.5 rounded capitalize transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#2B3344] text-[#FFFFFF] font-semibold shadow-sm'
                      : 'text-[#CBD5E1] hover:text-[#FFFFFF]'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#171C26] border border-[#333C4E] text-[11px] font-medium capitalize text-[#F1F5F9]">
            {role}
          </span>
        )}

        <div className="hidden md:flex items-center -space-x-1.5">
          {avatarList.slice(0, 5).map((peer) => (
            <button
              key={peer.clientId}
              type="button"
              onClick={() => setIdentityPromptOpen(true)}
              title={`${peer.name} (${peer.role}) — click to change your name`}
              style={{ backgroundColor: peer.color }}
              className="w-6 h-6 rounded-full border border-[#10131A] flex items-center justify-center text-[10px] font-semibold text-white cursor-pointer hover:ring-2 hover:ring-white/50 transition-shadow"
            >
              {getInitials(peer.name)}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setQuickOpenVisible(true)}
          title="Quick Open File (Ctrl+K)"
          className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-[#333C4E] bg-[#181D27] text-[#E2E8F0] hover:text-[#FFFFFF] hover:bg-[#232A38] hover:border-[#52607A] transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          disabled={role === 'viewer' || !activeFileId || isRunning}
          onClick={() => runActiveFile()}
          className="h-7 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#22C55E] hover:bg-[#4ADE80] disabled:bg-[#2A3140] disabled:text-[#94A3B8] disabled:opacity-60 disabled:cursor-not-allowed text-[#052E16] text-xs font-semibold shadow-[0_0_16px_rgba(34,197,94,0.22)] disabled:shadow-none transition-all cursor-pointer"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>{isRunning ? 'Running...' : 'Run Code'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShareModalOpen(true)}
          className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#333C4E] bg-[#181D27] hover:bg-[#232A38] hover:border-[#52607A] text-xs font-medium text-[#F8FAFC] transition-colors cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5 text-[#CBD5E1]" />
          <span>Share</span>
        </button>

        {voiceJoined ? (
          <div className="inline-flex items-center gap-1 rounded-md border border-[#333C4E] bg-[#171C26] px-1.5 py-0.5">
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
                  ? 'bg-[#5C1B18]/80 text-[#FAD2CF] cursor-not-allowed opacity-90'
                  : voiceMuted
                    ? 'bg-[#5C1B18]/70 text-[#FAD2CF] cursor-pointer'
                    : voiceSpeaking
                      ? 'bg-[#1D3B2A] text-[#6EE7B7] cursor-pointer'
                      : 'bg-[#222938] text-[#F8FAFC] hover:bg-[#2E374B] cursor-pointer'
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
            <span className="px-1 text-[10px] font-mono text-[#E2E8F0]">
              {voicePeers.length || 1}
            </span>
            <button
              type="button"
              onClick={() => voiceActions?.leave()}
              title="Leave voice call"
              className="h-6 w-6 inline-flex items-center justify-center rounded text-[#FB7185] hover:bg-[#5C1B18]/60 cursor-pointer"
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
            className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#333C4E] bg-[#181D27] hover:bg-[#232A38] hover:border-[#52607A] disabled:opacity-50 text-xs font-medium text-[#F8FAFC] transition-colors cursor-pointer"
          >
            <Headphones className="w-3.5 h-3.5 text-[#34D399]" />
            <span>{voiceConnecting ? 'Connecting...' : 'Voice'}</span>
          </button>
        )}
      </div>
    </header>
  );
}
