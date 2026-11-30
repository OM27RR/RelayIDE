import { useState } from 'react';
import { ArrowLeft, Play, Search, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CollaboratorRole } from '@devsync/shared';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { COLLAB_COLORS } from '@/utils/collabIdentity';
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
  const setRole = useWorkspaceStore((s) => s.setRole);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const setLocalUser = useWorkspaceStore((s) => s.setLocalUser);
  const onlinePeers = useWorkspaceStore((s) => s.onlinePeers);
  const isRunning = useWorkspaceStore((s) => s.isRunning);
  const runActiveFile = useWorkspaceStore((s) => s.runActiveFile);
  const setShareModalOpen = useWorkspaceStore((s) => s.setShareModalOpen);
  const setQuickOpenVisible = useWorkspaceStore((s) => s.setQuickOpenVisible);

  const [identityOpen, setIdentityOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(localUser.name);

  const activePath = activeFileId ? getFilePath(activeFileId, files) : '';

  const avatarList =
    onlinePeers.length > 0
      ? onlinePeers
      : [
          {
            clientId: 0,
            userId: localUser.userId,
            name: localUser.name,
            color: localUser.color,
            role,
            activeFileId,
          },
        ];

  const applyIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameDraft.trim();
    if (!clean) return;
    setLocalUser({
      userId: `user-${clean.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user'}`,
      name: clean,
    });
    setIdentityOpen(false);
  };

  return (
    <header className="h-11 shrink-0 border-b border-[#1F242D] bg-[#111318] px-3 flex items-center justify-between gap-3 select-none relative">
      <div className="flex items-center gap-2.5 min-w-0 text-xs">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 text-[#8B949E] hover:text-[#E6EDF3] transition-colors shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Dashboard</span>
        </Link>

        <span className="text-[#30363D]">/</span>
        <span className="font-medium text-[#E6EDF3] truncate">{projectName}</span>

        {activePath && (
          <>
            <span className="text-[#484F58]">/</span>
            <span className="font-mono text-[#8B949E] truncate">{activePath}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div
          className="hidden sm:inline-flex items-center rounded-md bg-[#0D0F12] border border-[#1F242D] p-0.5 text-[11px]"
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
                    ? 'bg-[#1F242D] text-[#E6EDF3] font-medium'
                    : 'text-[#7D8590] hover:text-[#E6EDF3]'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        <div className="hidden md:flex items-center -space-x-1.5">
          {avatarList.slice(0, 5).map((peer) => (
            <button
              key={peer.clientId}
              type="button"
              onClick={() => {
                setNameDraft(localUser.name);
                setIdentityOpen((prev) => !prev);
              }}
              title={`${peer.name} (${peer.role}) — click to set your tab identity`}
              style={{ backgroundColor: peer.color }}
              className="w-6 h-6 rounded-full border border-[#111318] flex items-center justify-center text-[10px] font-semibold text-white cursor-pointer hover:ring-2 hover:ring-[#E6EDF3]/40 transition-shadow"
            >
              {getInitials(peer.name)}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setQuickOpenVisible(true)}
          title="Quick Open File (Ctrl+K)"
          className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-[#1F242D] bg-[#161920] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#30363D] transition-colors cursor-pointer"
        >
          <Search className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          disabled={role === 'viewer' || !activeFileId || isRunning}
          onClick={() => runActiveFile()}
          className="h-7 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#6366F1] hover:bg-[#5558E6] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-medium transition-colors cursor-pointer"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>{isRunning ? 'Running...' : 'Run Code'}</span>
        </button>

        <button
          type="button"
          onClick={() => setShareModalOpen(true)}
          className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#1F242D] bg-[#161920] hover:border-[#30363D] text-xs text-[#E6EDF3] transition-colors cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5 text-[#8B949E]" />
          <span>Share</span>
        </button>
      </div>

      {identityOpen && (
        <div className="absolute right-3 top-12 z-50 w-64 rounded-lg border border-[#1F242D] bg-[#111318] p-3 shadow-2xl space-y-2.5">
          <div className="text-[11px] font-medium text-[#E6EDF3]">
            Collaborator Identity (This Tab)
          </div>
          <form onSubmit={applyIdentity} className="space-y-2.5">
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Display name (e.g. Aarav)"
              className="w-full px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#1F242D] focus:border-[#6366F1] text-xs text-[#E6EDF3] outline-none"
            />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {COLLAB_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setLocalUser({ color })}
                    style={{ backgroundColor: color }}
                    className={`w-4 h-4 rounded-full cursor-pointer ${
                      localUser.color === color ? 'ring-2 ring-white ring-offset-1 ring-offset-[#111318]' : ''
                    }`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-[#6366F1] hover:bg-[#5558E6] text-[11px] font-medium text-white cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </header>
  );
}
