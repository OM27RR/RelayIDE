import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import {
  AUTH_EMAIL_STORAGE_KEY,
  apiFetch,
  clearAuthSession,
  saveAuthSession,
} from '@/utils/apiClient';

type ModalMode = 'project' | 'file' | 'folder';

interface RecentProjectItem {
  id: string;
  name: string;
  devsLabel?: string;
  isNew?: boolean;
  icon?: 'folder' | 'description';
  isPrimaryIcon?: boolean;
  targetProjectId: string;
}

const DEFAULT_RECENT_PROJECTS: RecentProjectItem[] = [
  {
    id: 'payments-gateway',
    name: 'payments-gateway',
    devsLabel: '3 devs',
    icon: 'folder',
    isPrimaryIcon: true,
    targetProjectId: 'payments-gateway',
  },
  {
    id: 'realtime-sync-engine',
    name: 'realtime-sync-engine',
    devsLabel: '2 devs',
    icon: 'folder',
    targetProjectId: 'realtime-sync-engine',
  },
  {
    id: 'auth-service-argon2',
    name: 'auth-service-argon2',
    devsLabel: '4 devs',
    icon: 'folder',
    targetProjectId: 'auth-service-argon2',
  },
];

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
  const createNode = useWorkspaceStore((s) => s.createNode);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('project');
  const [modalInput, setModalInput] = useState('');
  const [recentProjects, setRecentProjects] = useState<RecentProjectItem[]>(
    DEFAULT_RECENT_PROJECTS,
  );
  const [userEmail, setUserEmail] = useState<string>(() => {
    try {
      return (
        window.sessionStorage.getItem(AUTH_EMAIL_STORAGE_KEY) ||
        'alex.chen@gmail.com'
      );
    } catch {
      return 'alex.chen@gmail.com';
    }
  });

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const me = await apiFetch<{ user: { email: string } }>('/api/auth/me');
        if (!cancelled && me.user?.email) {
          setUserEmail(me.user.email);
          saveAuthSession(me.user.email);
        }
        const res = await apiFetch<{
          projects: Array<{
            id: string;
            slug: string;
            name: string;
            collaboratorsCount?: number;
          }>;
        }>('/api/projects');
        if (!cancelled && res.projects?.length > 0) {
          const dbItems: RecentProjectItem[] = res.projects.map((p, idx) => ({
            id: p.id,
            name: p.name,
            devsLabel: `${p.collaboratorsCount ?? 1} ${(p.collaboratorsCount ?? 1) === 1 ? 'dev' : 'devs'}`,
            icon: 'folder',
            isPrimaryIcon: idx === 0,
            targetProjectId: p.slug,
          }));
          setRecentProjects(dbItems);
        }
      } catch {
        // Keep default fallback list when browsing without backend session
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

    if (modalMode === 'file' || modalMode === 'folder') {
      createNode(val, modalMode, null);
    }

    let targetId =
      modalMode === 'project' ? slugifyProject(val) : activeProjectId;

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
    }

    const newItem: RecentProjectItem = {
      id: `${modalMode}-${Date.now()}`,
      name: val,
      isNew: true,
      icon: modalMode === 'file' ? 'description' : 'folder',
      isPrimaryIcon: true,
      targetProjectId: targetId,
    };

    setRecentProjects((prev) => [newItem, ...prev]);
    setModalOpen(false);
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
            <span
              role="status"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-stitch-label text-[11px] leading-[14px] tracking-[0.3px] font-semibold"
            >
              <span
                className="w-1.5 h-1.5 rounded-full bg-success"
                aria-hidden="true"
              />
              <span>JWT Session Active</span>
            </span>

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
          <aside className="lg:col-span-3 min-h-[calc(100vh-3.5rem)] border-r border-outline-variant bg-surface-container-low p-gutter-md flex flex-col justify-between gap-gutter-lg">
            <div className="flex flex-col gap-gutter-lg">
              {/* Explorer Header */}
              <div className="flex items-center justify-between">
                <span className="font-stitch-label text-[12px] leading-[16px] font-semibold text-on-surface-variant uppercase tracking-wider">
                  Explorer
                </span>
                <div className="flex items-center gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => openModal('file')}
                    aria-label="New file"
                    title="New file"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] bg-transparent text-on-surface-variant hover:bg-surface-container hover:text-on-surface focus-visible:outline-2 focus-visible:outline-primary transition-colors duration-150 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      note_add
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal('folder')}
                    aria-label="New folder"
                    title="New folder"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-[8px] bg-transparent text-on-surface-variant hover:bg-surface-container hover:text-on-surface focus-visible:outline-2 focus-visible:outline-primary transition-colors duration-150 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      create_new_folder
                    </span>
                  </button>
                </div>
              </div>

              {/* Active Project Empty Tree */}
              <div className="rounded-[8px] bg-surface-container-lowest border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <p className="font-stitch-body text-[13px] leading-[19px] text-on-surface-variant text-pretty">
                  No project is currently open. Create a project or add files to
                  begin.
                </p>
                <button
                  type="button"
                  onClick={() => openModal('project')}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-2 rounded-[8px] bg-primary text-on-primary font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold hover:opacity-90 focus-visible:outline-2 focus-visible:outline-primary transition-colors duration-150 cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-[16px]"
                    aria-hidden="true"
                  >
                    add
                  </span>
                  <span>New project</span>
                </button>
              </div>

              {/* Recent Projects */}
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-on-surface-variant">
                  Recent projects
                </span>
                <ul
                  id="recent-projects-list"
                  className="flex flex-col gap-gutter-xs"
                >
                  {recentProjects.map((item) => (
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
              </div>
            </div>

            {/* Sidebar Footer */}
            <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between text-on-surface-variant">
              <span className="font-stitch-mono text-[11px] leading-[16px] font-medium">
                Sync: Ready
              </span>
              <span className="font-stitch-mono text-[11px] leading-[16px] font-medium tabular-nums">
                v1.0
              </span>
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

            {/* Quick Keyboard Reference */}
            <section className="rounded-[12px] bg-surface-container-low border border-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex items-center gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[18px] text-primary"
                  aria-hidden="true"
                >
                  group_add
                </span>
                <span className="font-stitch-body text-[14px] leading-[21px] text-on-surface">
                  Collaborators can join any project using their registered
                  Gmail ID.
                </span>
              </div>
              <span className="font-stitch-mono text-[11px] leading-[16px] font-medium text-on-surface-variant">
                Command Palette: Ctrl+K
              </span>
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
    </div>
  );
}
