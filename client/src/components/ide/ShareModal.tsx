import { useState } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { CollaboratorRole } from '@devsync/shared';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export function ShareModal() {
  const shareModalOpen = useWorkspaceStore((s) => s.shareModalOpen);
  const setShareModalOpen = useWorkspaceStore((s) => s.setShareModalOpen);
  const collaborators = useWorkspaceStore((s) => s.collaborators);
  const projectName = useWorkspaceStore((s) => s.projectName);
  const role = useWorkspaceStore((s) => s.role);
  const inviteCollaborator = useWorkspaceStore((s) => s.inviteCollaborator);

  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CollaboratorRole>('editor');

  if (!shareModalOpen) return null;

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
          <h2 className="text-sm font-medium text-[#E6EDF3]">
            Share "{projectName}"
          </h2>
          <button
            type="button"
            onClick={() => setShareModalOpen(false)}
            className="text-[#7D8590] hover:text-[#E6EDF3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {role === 'owner' && (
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

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {collaborators.map((c) => (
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
          </div>
        </div>
      </div>
    </div>
  );
}
