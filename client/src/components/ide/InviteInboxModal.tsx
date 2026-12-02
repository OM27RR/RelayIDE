import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Mail, X } from 'lucide-react';
import type { PendingProjectInvite } from '@devsync/shared';
import { apiFetch, getStoredAuthToken } from '@/utils/apiClient';

interface InviteInboxModalProps {
  onAccepted?: (project: {
    id: string;
    slug: string;
    name: string;
    collaboratorsCount?: number;
  }) => void;
}

export function InviteInboxModal({ onAccepted }: InviteInboxModalProps) {
  const navigate = useNavigate();
  const [invites, setInvites] = useState<PendingProjectInvite[]>([]);
  const [minimized, setMinimized] = useState(false);
  const [respondingSlug, setRespondingSlug] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchPendingInvites = useCallback(async () => {
    if (!getStoredAuthToken()) return;
    try {
      const res = await apiFetch<{ invites: PendingProjectInvite[] }>(
        '/api/projects/invites/pending',
      );
      if (Array.isArray(res.invites)) {
        setInvites((prev) => {
          const prevSlugs = new Set(prev.map((i) => i.projectSlug));
          const hasNew = res.invites.some((i) => !prevSlugs.has(i.projectSlug));
          if (hasNew) {
            setMinimized(false);
          }
          return res.invites;
        });
      }
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    void fetchPendingInvites();
    const timer = window.setInterval(() => {
      void fetchPendingInvites();
    }, 8000);
    const onFocus = () => {
      void fetchPendingInvites();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [fetchPendingInvites]);

  if (invites.length === 0) return null;

  const handleRespond = async (
    invite: PendingProjectInvite,
    action: 'accept' | 'decline',
  ) => {
    if (respondingSlug) return;
    setRespondingSlug(invite.projectSlug);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        project?: {
          id: string;
          slug: string;
          name: string;
          collaboratorsCount?: number;
        };
      }>(`/api/projects/${encodeURIComponent(invite.projectSlug)}/invites/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setInvites((prev) =>
        prev.filter((i) => i.projectSlug !== invite.projectSlug),
      );
      if (action === 'accept') {
        if (res.project) {
          onAccepted?.(res.project);
        }
        navigate(`/workspace/${encodeURIComponent(invite.projectSlug)}`);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to respond to invitation.',
      );
    } finally {
      setRespondingSlug(null);
    }
  };

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#F1F3F4] text-[#202124] shadow-xl text-xs font-semibold hover:opacity-90 cursor-pointer"
      >
        <Mail className="w-3.5 h-3.5" />
        <span>
          {invites.length} project {invites.length === 1 ? 'invite' : 'invites'}
        </span>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#17181B]/70 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border border-[#3C4043] bg-[#28292C] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#3C4043] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-[#F1F3F4]" />
            <h2 className="text-sm font-medium text-[#E8EAED]">
              Project Invitation{invites.length > 1 ? `s (${invites.length})` : ''}
            </h2>
          </div>
          <button
            type="button"
            title="Remind me later"
            onClick={() => setMinimized(true)}
            className="text-[#9AA0A6] hover:text-[#E8EAED] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-96 overflow-y-auto">
          {errorMsg && (
            <div className="px-3 py-2 rounded border border-[#F28B82]/40 bg-[#5C1B18]/60 text-xs text-[#FAD2CF]">
              {errorMsg}
            </div>
          )}

          {invites.map((invite) => {
            const busy = respondingSlug === invite.projectSlug;
            return (
              <div
                key={invite.projectSlug}
                className="p-3 rounded-md bg-[#202124] border border-[#3C4043] space-y-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#E8EAED] truncate">
                      {invite.projectName}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#303134] capitalize text-[11px] text-[#BDC1C6] shrink-0">
                      {invite.role}
                    </span>
                  </div>
                  <p className="text-xs text-[#BDC1C6]">
                    <span className="text-[#E8EAED] font-medium">
                      {invite.ownerName}
                    </span>{' '}
                    ({invite.ownerEmail}) invited you to collaborate on this workspace.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={Boolean(respondingSlug)}
                    onClick={() => void handleRespond(invite, 'decline')}
                    className="px-3 py-1.5 rounded border border-[#3C4043] bg-[#28292C] hover:bg-[#35363A] disabled:opacity-50 text-xs text-[#BDC1C6] cursor-pointer"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(respondingSlug)}
                    onClick={() => void handleRespond(invite, 'accept')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#F1F3F4] hover:opacity-90 disabled:opacity-50 text-xs font-medium text-[#202124] cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{busy ? 'Creating...' : 'Accept & Open'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
