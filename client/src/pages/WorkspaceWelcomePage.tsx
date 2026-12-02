import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { FileNode } from '@devsync/shared';
import { InviteInboxModal } from '@/components/ide/InviteInboxModal';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import {
  apiFetch,
  clearAuthSession,
  getStoredAuthEmail,
  getStoredAuthToken,
  saveAuthSession,
} from '@/utils/apiClient';
import {
  getBoilerplateForFilename,
  getLanguageMeta,
} from '@/utils/languageMeta';

type ModalMode = 'project' | 'file' | 'folder';

interface ProjectListItem {
  id: string;
  name: string;
  devsLabel?: string;
  isNew?: boolean;
  icon?: 'folder' | 'description';
  isPrimaryIcon?: boolean;
  targetProjectId: string;
}

const LOCAL_PROJECTS_KEY = 'devsync:local-projects';

function readLocalProjects(): ProjectListItem[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ProjectListItem[]) : [];
  } catch {
    return [];
  }
}

function writeLocalProjects(items: ProjectListItem[]): void {
  try {
    window.localStorage.setItem(LOCAL_PROJECTS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

const MODAL_CONFIG: Record<
  ModalMode,
  { title: string; label: string; placeholder: string; submit: string }
> = {
  project: {
    title: 'Create new project',
    label: 'Project name',
    placeholder: 'api-gateway-v2',
    submit: 'Create project',
  },
  file: {
    title: 'Create new file',
    label: 'File name',
    placeholder: 'src/index.ts',
    submit: 'Create file',
  },
  folder: {
    title: 'Create new folder',
    label: 'Folder name',
    placeholder: 'src/components',
    submit: 'Create folder',
  },
};

function slugifyProject(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'devsync-workspace';
}

export function WorkspaceWelcomePage() {
  const navigate = useNavigate();
  const activeProjectId = useWorkspaceStore((s) => s.projectId);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const setLocalUser = useWorkspaceStore((s) => s.setLocalUser);
  const createNode = useWorkspaceStore((s) => s.createNode);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('project');
  const [modalInput, setModalInput] = useState('');
  const [projects, setProjects] = useState<ProjectListItem[]>(() =>
    readLocalProjects(),
  );
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [userEmail, setUserEmail] = useState<string>(
    () => getStoredAuthEmail() || 'alex.chen@gmail.com',
  );

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!getStoredAuthToken()) {
      navigate('/login', { replace: true });
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const me = await apiFetch<{
          user: { id: string; name: string; email: string; avatarColor?: string };
        }>('/api/auth/me');
        if (!cancelled && me.user?.email) {
          setUserEmail(me.user.email);
          saveAuthSession(me.user.email);
          if (me.user.id) {
            setLocalUser({
              userId: me.user.id,
              name: me.user.name || me.user.email,
              color: me.user.avatarColor || '#6366F1',
            });
          }
        }
        const res = await apiFetch<{
          projects: Array<{
            id: string;
            slug: string;
            name: string;
            collaboratorsCount?: number;
          }>;
        }>('/api/projects');
        if (!cancelled && Array.isArray(res.projects)) {
          const dbItems: ProjectListItem[] = res.projects.map((p, idx) => ({
            id: p.id,
            name: p.name,
            devsLabel: `${p.collaboratorsCount ?? 1} ${(p.collaboratorsCount ?? 1) === 1 ? 'dev' : 'devs'}`,
            icon: 'folder',
            isPrimaryIcon: idx === 0,
            targetProjectId: p.slug,
          }));
          setProjects(dbItems);
          writeLocalProjects(dbItems);
        }
      } catch (err) {
        if (
          !cancelled &&
          err instanceof Error &&
          /not authenticated|401/i.test(err.message)
        ) {
          clearAuthSession();
          navigate('/login', { replace: true });
        }
      } finally {
        if (!cancelled) setLoadingProjects(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navigate, setLocalUser]);

  const openModal = (mode: ModalMode) => {
    setModalMode(mode);
    setModalInput('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (modalOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [modalOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = modalInput.trim();
    if (!val) return;

    let targetId =
      modalMode === 'project'
        ? slugifyProject(val)
        : projects.find((p) => p.targetProjectId === activeProjectId)?.targetProjectId ||
          projects[0]?.targetProjectId ||
          activeProjectId;

    if (modalMode === 'project') {
      try {
        const created = await apiFetch<{
          project: { id: string; slug: string; name: string };
        }>('/api/projects', {
          method: 'POST',
          body: JSON.stringify({ name: val }),
        });
        if (created.project?.slug) {
          targetId = created.project.slug;
        }
      } catch {
        // Continue locally if user is not signed in via JWT session
      }
    } else {
      if (projects.length === 0) {
        try {
          const createdProj = await apiFetch<{
            project: { id: string; slug: string; name: string };
          }>('/api/projects', {
            method: 'POST',
            body: JSON.stringify({ name: 'DevSync Workspace' }),
          });
          if (createdProj.project?.slug) {
            targetId = createdProj.project.slug;
          }
        } catch {
          // Continue with activeProjectId if unauthenticated
        }
      }

      const id = `${modalMode}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const meta = modalMode === 'file' ? getLanguageMeta(val) : null;
      const initialTemplate =
        modalMode === 'file' ? getBoilerplateForFilename(val) : '';
      const node: FileNode = {
        id,
        name: val,
        type: modalMode,
        parentId: null,
        language: meta?.supportedLanguage,
        updatedAt: new Date().toISOString(),
        ownerId: localUser.userId,
        ownerName: localUser.name,
        removedUserIds: [],
      };

      try {
        await apiFetch(`/api/projects/${encodeURIComponent(targetId)}/files`, {
          method: 'PUT',
          body: JSON.stringify({
            node,
            ...(modalMode === 'file' ? { content: initialTemplate } : {}),
          }),
        });
      } catch {
        // Fall back to in-memory creation when offline
        createNode(val, modalMode, null);
      }
    }

    const newItem: ProjectListItem = {
      id: `${modalMode}-${Date.now()}`,
      name: val,
      isNew: true,
      icon: modalMode === 'file' ? 'description' : 'folder',
      isPrimaryIcon: true,
      targetProjectId: targetId,
    };

    setProjects((prev) => {
      const next = [newItem, ...prev];
      if (modalMode === 'project') {
        writeLocalProjects(next);
      }
      return next;
    });
    setModalOpen(false);
    navigate(`/workspace/${encodeURIComponent(targetId)}`);
  };

  const handleSignOut = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore logout network error
    }
    clearAuthSession();
    navigate('/login');
  };

  const currentConfig = MODAL_CONFIG[modalMode];

  return (
    <div className="bg-black text-on-surface font-stitch-body antialiased">
      <div className="relative min-h-screen flex flex-col bg-black overflow-hidden">
        {/* Top Workspace Bar */}
        <header className="w-full h-14 px-gutter-lg border-b border-outline-variant bg-surface-container-lowest flex items-center justify-between gap-gutter-md sticky top-0 z-20">
          <div className="flex items-center gap-gutter-md">
            <Link
              to="/"
              className="flex items-center gap-gutter-sm focus-visible:outline-2 focus-visible:outline-primary rounded-[8px]"
            >
              <span className="w-7 h-7 rounded-[8px] bg-primary text-on-primary inline-flex items-center justify-center">
                <span
                  className="material-symbols-outlined text-[18px]"
                  aria-hidden="true"
                >
                  sync_alt
                </span>
              </span>
              <span className="font-title text-[16px] leading-[24px] font-semibold text-on-surface">
                DevSync
              </span>
            </Link>
            <span className="text-outline-variant select-none">/</span>
            <span className="font-stitch-body text-[14px] leading-[21px] text-on-surface-variant">
              Workspace
            </span>
          </div>

          <div className="flex items-center gap-gutter-md">
            <div className="flex items-center gap-gutter-sm px-2.5 py-1 rounded-[8px] bg-surface-container-low border border-outline-variant">
              <span
                className="w-2 h-2 rounded-full bg-success"
                aria-hidden="true"
              />
              <span className="font-stitch-mono text-[11px] leading-[16px] font-medium text-on-surface">
                {userEmail}
              </span>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-gutter-xs px-2.5 py-1.5 rounded-[8px] text-on-surface-variant hover:bg-surface-container hover:text-on-surface font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold transition-colors duration-150 cursor-pointer"
            >
              <span
                className="material-symbols-outlined text-[16px]"
                aria-hidden="true"
              >
                logout
              </span>
              <span>Sign out</span>
            </button>
          </div>
        </header>

        {/* Main IDE Shell: Explorer Sidebar + Welcome Canvas */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12">
          {/* Explorer Sidebar */}
          <aside className="lg:col-span-3 min-h-[calc(100vh-3.5rem)] border-r border-outline-variant bg-surface-container-low p-gutter-md flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-lg">
              {/* Explorer Header */}
              <div className="flex items-center justify-between">
                <span className="font-stitch-label text-[12px] leading-[16px] font-semibold text-on-surface-variant uppercase tracking-wider">
                  Explorer
                </span>
              </div>

              {/* All Projects */}
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-on-surface-variant">
                  All projects
                </span>
                {loadingProjects && projects.length === 0 ? (
                  <p className="font-stitch-body text-[13px] leading-[19px] text-on-surface-variant px-2.5 py-2">
                    Loading projects...
                  </p>
                ) : projects.length === 0 ? (
                  <p className="font-stitch-body text-[13px] leading-[19px] text-on-surface-variant px-2.5 py-2">
                    No projects yet. Create one to get started.
                  </p>
                ) : (
                  <ul
                    id="recent-projects-list"
                    className="flex flex-col gap-gutter-xs"
                  >
                    {projects.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/workspace/${item.targetProjectId}`)
                          }
                          className={`w-full text-left px-2.5 py-2 rounded-[8px] ${
                            item.isNew ? 'bg-primary-container/40' : ''
                          } hover:bg-surface-container flex items-center justify-between gap-gutter-sm transition-colors duration-150 cursor-pointer`}
                        >
                          <div className="flex items-center gap-gutter-sm min-w-0">
                            <span
                              className={`material-symbols-outlined text-[18px] ${
                                item.isPrimaryIcon
                                  ? 'text-primary'
                                  : 'text-secondary'
                              } shrink-0`}
                              aria-hidden="true"
                            >
                              {item.icon || 'folder'}
                            </span>
                            <span className="font-stitch-mono text-[13px] leading-[20px] font-medium text-on-surface truncate">
                              {item.name}
                            </span>
                          </div>
                          {item.isNew ? (
                            <span className="font-stitch-label text-[11px] leading-[14px] tracking-[0.3px] font-semibold text-primary shrink-0">
                              New
                            </span>
                          ) : (
                            <span className="font-stitch-label text-[11px] leading-[14px] tracking-[0.3px] font-semibold text-on-surface-variant tabular-nums shrink-0">
                              {item.devsLabel}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </aside>

          {/* Main Welcome Canvas */}
          <main className="lg:col-span-9 p-gutter-xl flex flex-col justify-center max-w-4xl mx-auto w-full gap-gutter-xl">
            <header className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-[26px] leading-[32px] tracking-[-0.25px] md:text-[34px] md:leading-[42px] md:tracking-[-0.4px] font-semibold text-on-surface">
                Welcome to DevSync
              </h1>
              <p className="font-stitch-body text-[16px] leading-[24px] text-on-surface-variant text-pretty max-w-prose">
                Create a new project to invite collaborators, or add files and
                folders directly to your workspace.
              </p>
            </header>

            {/* Primary Action Cards */}
            <section
              aria-label="Start actions"
              className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch"
            >
              {/* New Project Card */}
              <article className="h-full rounded-[12px] bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm">
                <div className="flex flex-col gap-gutter-sm">
                  <div className="w-10 h-10 rounded-[8px] bg-primary-container text-on-primary-container inline-flex items-center justify-center">
                    <span
                      className="material-symbols-outlined text-[22px]"
                      aria-hidden="true"
                    >
                      add_box
                    </span>
                  </div>
                  <header className="flex flex-col gap-gutter-xs">
                    <h2 className="font-title text-[20px] leading-[28px] tracking-[-0.1px] font-semibold text-on-surface">
                      New project
                    </h2>
                    <p className="font-stitch-body text-[14px] leading-[21px] text-on-surface-variant text-pretty">
                      Initialize a shared repository with real-time file sync
                      for your team.
                    </p>
                  </header>
                </div>
                <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
                  <span className="font-stitch-mono text-[11px] leading-[16px] font-medium text-on-surface-variant">
                    Ctrl+Shift+P
                  </span>
                  <button
                    type="button"
                    onClick={() => openModal('project')}
                    className="inline-flex items-center justify-center gap-gutter-xs px-3 py-1.5 rounded-[8px] bg-primary text-on-primary font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold hover:opacity-90 focus-visible:outline-2 focus-visible:outline-primary transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Create</span>
                  </button>
                </footer>
              </article>

              {/* New File Card */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => openModal('file')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openModal('file');
                  }
                }}
                className="h-full rounded-[12px] bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md cursor-pointer hover:border-primary hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-150 ease-out"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="w-10 h-10 rounded-[8px] bg-secondary-container text-on-secondary-container inline-flex items-center justify-center">
                    <span
                      className="material-symbols-outlined text-[22px]"
                      aria-hidden="true"
                    >
                      note_add
                    </span>
                  </div>
                  <header className="flex flex-col gap-gutter-xs">
                    <h2 className="font-title text-[20px] leading-[28px] tracking-[-0.1px] font-semibold text-on-surface">
                      New file
                    </h2>
                    <p className="font-stitch-body text-[14px] leading-[21px] text-on-surface-variant text-pretty">
                      Create a new source, config, or markdown file inside your
                      workspace.
                    </p>
                  </header>
                </div>
                <div className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between gap-gutter-sm text-on-surface-variant">
                  <span className="font-stitch-mono text-[11px] leading-[16px] font-medium text-on-surface-variant">
                    Ctrl+N
                  </span>
                  <span className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-primary whitespace-nowrap">
                    Create file
                  </span>
                </div>
              </div>

              {/* New Folder Card */}
              <div
                role="button"
                tabIndex={0}
                onClick={() => openModal('folder')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openModal('folder');
                  }
                }}
                className="h-full rounded-[12px] bg-surface-container-lowest border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md cursor-pointer hover:border-primary hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-150 ease-out"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="w-10 h-10 rounded-[8px] bg-secondary-container text-on-secondary-container inline-flex items-center justify-center">
                    <span
                      className="material-symbols-outlined text-[22px]"
                      aria-hidden="true"
                    >
                      create_new_folder
                    </span>
                  </div>
                  <header className="flex flex-col gap-gutter-xs">
                    <h2 className="font-title text-[20px] leading-[28px] tracking-[-0.1px] font-semibold text-on-surface">
                      New folder
                    </h2>
                    <p className="font-stitch-body text-[14px] leading-[21px] text-on-surface-variant text-pretty">
                      Organize modules, API routes, and shared assets into
                      directories.
                    </p>
                  </header>
                </div>
                <div className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between gap-gutter-sm text-on-surface-variant">
                  <span className="font-stitch-mono text-[11px] leading-[16px] font-medium text-on-surface-variant">
                    Ctrl+Shift+N
                  </span>
                  <span className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-primary whitespace-nowrap">
                    Create folder
                  </span>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>

      {/* Interactive Creation Modal */}
      {modalOpen && (
        <div
          id="create-modal"
          className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[12px] bg-surface-container-lowest border border-outline-variant p-gutter-lg shadow-lg flex flex-col gap-gutter-md"
          >
            <header className="flex items-center justify-between">
              <h2
                id="modal-title"
                className="font-title text-[20px] leading-[28px] tracking-[-0.1px] font-semibold text-on-surface"
              >
                {currentConfig.title}
              </h2>
              <button
                id="close-modal"
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close dialog"
                className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </header>

            <form
              id="create-form"
              onSubmit={handleSubmit}
              className="flex flex-col gap-gutter-md"
            >
              <label className="flex flex-col gap-gutter-xs">
                <span
                  id="modal-input-label"
                  className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-on-surface"
                >
                  {currentConfig.label}
                </span>
                <input
                  ref={inputRef}
                  id="modal-input"
                  type="text"
                  required
                  value={modalInput}
                  onChange={(e) => setModalInput(e.target.value)}
                  placeholder={currentConfig.placeholder}
                  className="w-full px-3.5 py-2.5 rounded-[8px] border border-outline-variant bg-surface-container-lowest text-on-surface font-stitch-mono text-[13px] leading-[20px] font-medium placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
              </label>
              <div className="flex items-center justify-end gap-gutter-sm">
                <button
                  id="cancel-modal"
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-gutter-md py-2 rounded-[8px] border border-outline-variant text-on-surface font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold hover:bg-surface-container-low cursor-pointer"
                >
                  <span>Cancel</span>
                </button>
                <button
                  type="submit"
                  className="px-gutter-md py-2 rounded-[8px] bg-primary text-on-primary font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold hover:opacity-90 cursor-pointer"
                >
                  <span id="modal-submit-label">{currentConfig.submit}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <InviteInboxModal
        onAccepted={(acceptedProj) => {
          setProjects((prev) => {
            const nextItem: ProjectListItem = {
              id: acceptedProj.id,
              name: acceptedProj.name,
              devsLabel: `${acceptedProj.collaboratorsCount ?? 1} ${(acceptedProj.collaboratorsCount ?? 1) === 1 ? 'dev' : 'devs'}`,
              icon: 'folder',
              isPrimaryIcon: false,
              targetProjectId: acceptedProj.slug,
            };
            const next = [
              nextItem,
              ...prev.filter((p) => p.targetProjectId !== acceptedProj.slug),
            ];
            writeLocalProjects(next);
            return next;
          });
        }}
      />
    </div>
  );
}
