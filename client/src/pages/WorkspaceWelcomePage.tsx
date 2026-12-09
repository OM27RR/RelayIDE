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

interface NetworkNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface ProjectListItem {
  id: string;
  name: string;
  ownerId?: string;
  ownerEmail?: string;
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

function stageNodesInLocalWorkspace(
  projectSlug: string,
  newNodes: FileNode[],
  newContents: Record<string, string>,
  activeFileIdOverride?: string | null,
): void {
  const key = `devsync:workspace:${projectSlug}`;
  let existingFiles: FileNode[] = [];
  let existingContents: Record<string, string> = {};
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        files?: FileNode[];
        fileContents?: Record<string, string>;
      };
      if (Array.isArray(parsed.files)) existingFiles = parsed.files;
      if (parsed.fileContents && typeof parsed.fileContents === 'object') {
        existingContents = parsed.fileContents;
      }
    }
  } catch {
    // Ignore storage read errors
  }

  const byId = new Map<string, FileNode>(existingFiles.map((f) => [f.id, f]));
  for (const node of newNodes) {
    byId.set(node.id, node);
  }
  const mergedFiles = Array.from(byId.values());
  const mergedContents = { ...existingContents, ...newContents };

  try {
    window.localStorage.setItem(
      key,
      JSON.stringify({ files: mergedFiles, fileContents: mergedContents }),
    );
  } catch {
    // Ignore storage write errors
  }

  const store = useWorkspaceStore.getState();
  if (store.projectId === projectSlug) {
    const storeById = new Map<string, FileNode>(store.files.map((f) => [f.id, f]));
    for (const node of newNodes) {
      storeById.set(node.id, node);
    }
    const nextExpanded = Array.from(
      new Set([
        ...store.expandedFolderIds,
        ...newNodes.filter((n) => n.type === 'folder').map((n) => n.id),
      ]),
    );
    const nextOpenTabs = activeFileIdOverride
      ? Array.from(new Set([...store.openTabIds, activeFileIdOverride]))
      : store.openTabIds;
    useWorkspaceStore.setState({
      files: Array.from(storeById.values()),
      fileContents: { ...store.fileContents, ...newContents },
      expandedFolderIds: nextExpanded,
      openTabIds: nextOpenTabs,
      activeFileId: activeFileIdOverride ?? store.activeFileId,
    });
  }
}

export function WorkspaceWelcomePage() {
  const navigate = useNavigate();
  const activeProjectId = useWorkspaceStore((s) => s.projectId);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const setLocalUser = useWorkspaceStore((s) => s.setLocalUser);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('project');
  const [modalInput, setModalInput] = useState('');
  const [targetProjectSlug, setTargetProjectSlug] = useState('');
  const [modalBusy, setModalBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [projects, setProjects] = useState<ProjectListItem[]>(() =>
    readLocalProjects(),
  );
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>(
    () => getStoredAuthEmail() || 'alex.chen@gmail.com',
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    let width = 0;
    let height = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const NODE_COUNT = 42;
    const MAX_DIST = 190;
    const nodes: NetworkNode[] = [];
    let rafId = 0;

    function resize() {
      if (!canvas || !ctx) return;
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function initNodes() {
      nodes.length = 0;
      for (let i = 0; i < NODE_COUNT; i++) {
        const angle = (i * 2.399963) % (Math.PI * 2);
        const speed = 0.22 + (i % 4) * 0.06;
        nodes.push({
          x:
            ((i * 197) % Math.max(width, 1280)) *
            (width / Math.max(width, 1280)),
          y:
            ((i * 113) % Math.max(height, 800)) *
            (height / Math.max(height, 800)),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: i % 5 === 0 ? 2.6 : 1.7,
        });
      }
    }

    function render() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!prefersReducedMotion) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < -20) a.x = width + 20;
          if (a.x > width + 20) a.x = -20;
          if (a.y < -20) a.y = height + 20;
          if (a.y > height + 20) a.y = -20;
        }

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < MAX_DIST) {
            const alpha = (1 - dist / MAX_DIST) * 0.24;
            ctx.strokeStyle = `rgba(232, 234, 237, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1.15;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.r > 2) {
          ctx.fillStyle = 'rgba(232, 234, 237, 0.14)';
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r * 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle =
          n.r > 2 ? 'rgba(241, 243, 244, 0.62)' : 'rgba(232, 234, 237, 0.38)';
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    }

    const onResize = () => {
      resize();
      if (prefersReducedMotion) render();
    };

    resize();
    initNodes();
    render();
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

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
            ownerId?: string;
            ownerEmail?: string;
            collaboratorsCount?: number;
          }>;
        }>('/api/projects');
        if (!cancelled && Array.isArray(res.projects)) {
          const dbItems: ProjectListItem[] = res.projects.map((p, idx) => ({
            id: p.id,
            name: p.name,
            ownerId: p.ownerId,
            ownerEmail: p.ownerEmail,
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
    setModalError(null);
    setModalBusy(false);
    const defaultSlug =
      projects.find((p) => p.targetProjectId === activeProjectId)?.targetProjectId ||
      projects[0]?.targetProjectId ||
      '';
    setTargetProjectSlug(defaultSlug);
    setModalOpen(true);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && modalOpen) {
        setModalOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (inEditable || !(e.ctrlKey || e.metaKey)) return;

      const lower = e.key.toLowerCase();
      if (e.shiftKey && lower === 'p') {
        e.preventDefault();
        openModal('project');
      } else if (e.shiftKey && lower === 'n') {
        e.preventDefault();
        openModal('folder');
      } else if (!e.shiftKey && lower === 'n') {
        e.preventDefault();
        openModal('file');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    if (modalOpen) {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [modalOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (modalBusy) return;
    const rawVal = modalInput.trim();
    if (!rawVal) return;

    setModalError(null);
    setModalBusy(true);

    try {
      if (modalMode === 'project') {
        let targetId = slugifyProject(rawVal);
        let createdId = `project-${Date.now()}`;
        let createdName = rawVal;
        let ownerId = localUser.userId;
        let ownerEmail = userEmail.toLowerCase();

        if (getStoredAuthToken()) {
          try {
            const created = await apiFetch<{
              project: {
                id: string;
                slug: string;
                name: string;
                ownerId?: string;
                ownerEmail?: string;
              };
            }>('/api/projects', {
              method: 'POST',
              body: JSON.stringify({ name: rawVal }),
            });
            if (created.project?.slug) {
              targetId = created.project.slug;
              createdId = created.project.id || createdId;
              createdName = created.project.name || rawVal;
              ownerId = created.project.ownerId || ownerId;
              ownerEmail = (created.project.ownerEmail || ownerEmail).toLowerCase();
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : '';
            if (/401|not authenticated/i.test(msg)) {
              clearAuthSession();
              navigate('/login', { replace: true });
              return;
            }
            // Fall back cleanly if offline
          }
        }

        const newItem: ProjectListItem = {
          id: createdId,
          name: createdName,
          ownerId,
          ownerEmail,
          devsLabel: '1 dev',
          icon: 'folder',
          isPrimaryIcon: true,
          targetProjectId: targetId,
        };

        setProjects((prev) => {
          const next = [
            newItem,
            ...prev.filter((p) => p.targetProjectId !== targetId),
          ];
          writeLocalProjects(next);
          return next;
        });
        setModalOpen(false);
        navigate(`/workspace/${encodeURIComponent(targetId)}`);
        return;
      }

      // Create file or folder (supporting nested paths like src/index.ts or src/components)
      const segments = rawVal
        .replace(/\\/g, '/')
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean);
      if (segments.length === 0) return;

      let targetId =
        targetProjectSlug ||
        projects.find((p) => p.targetProjectId === activeProjectId)?.targetProjectId ||
        projects[0]?.targetProjectId ||
        '';
      let matchedProj = projects.find((p) => p.targetProjectId === targetId);

      const ensureRemoteProject = async (projName: string, existingItem?: ProjectListItem) => {
        const created = await apiFetch<{
          project: {
            id: string;
            slug: string;
            name: string;
            ownerId?: string;
            ownerEmail?: string;
          };
        }>('/api/projects', {
          method: 'POST',
          body: JSON.stringify({ name: projName }),
        });
        const newSlug = created.project.slug;
        const projItem: ProjectListItem = {
          id: created.project.id,
          name: created.project.name || projName,
          ownerId: created.project.ownerId || localUser.userId,
          ownerEmail: (created.project.ownerEmail || userEmail).toLowerCase(),
          devsLabel: '1 dev',
          icon: 'folder',
          isPrimaryIcon: true,
          targetProjectId: newSlug,
        };
        setProjects((prev) => {
          const filtered = existingItem
            ? prev.filter((p) => p.id !== existingItem.id && p.targetProjectId !== newSlug)
            : prev.filter((p) => p.targetProjectId !== newSlug);
          const next = [projItem, ...filtered];
          writeLocalProjects(next);
          return next;
        });
        return newSlug;
      };

      if (!targetId) {
        if (getStoredAuthToken()) {
          try {
            targetId = await ensureRemoteProject('DevSync Workspace');
          } catch {
            targetId = 'devsync-workspace';
          }
        } else {
          targetId = 'devsync-workspace';
        }
        if (!projects.some((p) => p.targetProjectId === targetId)) {
          const fallbackItem: ProjectListItem = {
            id: `project-${Date.now()}`,
            name: 'DevSync Workspace',
            ownerId: localUser.userId,
            ownerEmail: userEmail.toLowerCase(),
            devsLabel: '1 dev',
            icon: 'folder',
            isPrimaryIcon: true,
            targetProjectId: targetId,
          };
          setProjects((prev) => {
            const next = [fallbackItem, ...prev];
            writeLocalProjects(next);
            return next;
          });
        }
      }

      // Read any existing cached nodes in this workspace to reuse matching parent folders
      let existingFiles: FileNode[] = [];
      try {
        const rawCache = window.localStorage.getItem(`devsync:workspace:${targetId}`);
        if (rawCache) {
          const parsed = JSON.parse(rawCache) as { files?: FileNode[] };
          if (Array.isArray(parsed.files)) existingFiles = parsed.files;
        }
      } catch {
        // Ignore storage read errors
      }

      const now = new Date().toISOString();
      const createdNodes: FileNode[] = [];
      const createdContents: Record<string, string> = {};
      let parentId: string | null = null;
      let createdLeafFileId: string | null = null;

      const folderCount =
        modalMode === 'folder' ? segments.length : Math.max(0, segments.length - 1);

      for (let i = 0; i < folderCount; i++) {
        const folderName = segments[i];
        const existingFolder = existingFiles.find(
          (f) => f.type === 'folder' && f.parentId === parentId && f.name === folderName,
        );
        if (existingFolder) {
          parentId = existingFolder.id;
          continue;
        }
        const folderId = `folder-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`;
        const folderNode: FileNode = {
          id: folderId,
          name: folderName,
          type: 'folder',
          parentId,
          updatedAt: now,
          ownerId: localUser.userId,
          ownerName: localUser.name,
          removedUserIds: [],
          visibility: 'shared',
        };
        createdNodes.push(folderNode);
        existingFiles.push(folderNode);
        parentId = folderId;
      }

      if (modalMode === 'file') {
        const fileName = segments[segments.length - 1];
        const fileId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const meta = getLanguageMeta(fileName);
        const initialTemplate = getBoilerplateForFilename(fileName);
        const fileNode: FileNode = {
          id: fileId,
          name: fileName,
          type: 'file',
          parentId,
          language: meta.supportedLanguage,
          updatedAt: now,
          ownerId: localUser.userId,
          ownerName: localUser.name,
          removedUserIds: [],
          visibility: 'shared',
        };
        createdNodes.push(fileNode);
        createdContents[fileId] = initialTemplate;
        createdLeafFileId = fileId;
      }

      if (getStoredAuthToken() && createdNodes.length > 0) {
        try {
          await apiFetch(`/api/projects/${encodeURIComponent(targetId)}/files/batch`, {
            method: 'PUT',
            body: JSON.stringify({
              files: createdNodes,
              fileContents: createdContents,
            }),
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (/project not found/i.test(msg)) {
            try {
              targetId = await ensureRemoteProject(
                matchedProj?.name || targetId,
                matchedProj,
              );
              await apiFetch(`/api/projects/${encodeURIComponent(targetId)}/files/batch`, {
                method: 'PUT',
                body: JSON.stringify({
                  files: createdNodes,
                  fileContents: createdContents,
                }),
              });
            } catch (retryErr) {
              const retryMsg = retryErr instanceof Error ? retryErr.message : '';
              if (/edit access|viewer|403/i.test(retryMsg)) {
                setModalError(retryMsg);
                return;
              }
            }
          } else if (/edit access|viewer|403/i.test(msg)) {
            setModalError(msg);
            return;
          }
        }
      }

      if (createdNodes.length > 0) {
        stageNodesInLocalWorkspace(
          targetId,
          createdNodes,
          createdContents,
          createdLeafFileId,
        );
      }

      setModalOpen(false);
      navigate(`/workspace/${encodeURIComponent(targetId)}`);
    } finally {
      setModalBusy(false);
    }
  };

  const handleRenameProject = async (item: ProjectListItem) => {
    const clean = renameDraft.trim();
    if (!clean || clean === item.name) {
      setRenamingId(null);
      return;
    }

    setBusyProjectId(item.id);
    setProjectError(null);
    try {
      if (getStoredAuthToken()) {
        try {
          await apiFetch(
            `/api/projects/${encodeURIComponent(item.targetProjectId)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ name: clean }),
            },
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (!/project not found/i.test(msg)) {
            throw err;
          }
        }
      }

      setProjects((prev) => {
        const next = prev.map((p) =>
          p.id === item.id ? { ...p, name: clean } : p,
        );
        writeLocalProjects(next);
        return next;
      });
      if (useWorkspaceStore.getState().projectId === item.targetProjectId) {
        useWorkspaceStore.setState({ projectName: clean });
      }
      setRenamingId(null);
    } catch (err) {
      setProjectError(
        err instanceof Error ? err.message : 'Failed to rename project folder.',
      );
    } finally {
      setBusyProjectId(null);
    }
  };

  const handleDeleteProject = async (item: ProjectListItem) => {
    setBusyProjectId(item.id);
    setProjectError(null);
    try {
      if (getStoredAuthToken()) {
        try {
          await apiFetch(
            `/api/projects/${encodeURIComponent(item.targetProjectId)}`,
            {
              method: 'DELETE',
            },
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (!/project not found/i.test(msg)) {
            throw err;
          }
        }
      }

      try {
        window.localStorage.removeItem(`devsync:workspace:${item.targetProjectId}`);
        window.localStorage.removeItem(`devsync:executions:${item.targetProjectId}`);
      } catch {
        // Ignore storage errors
      }

      setProjects((prev) => {
        const next = prev.filter(
          (p) =>
            p.id !== item.id && p.targetProjectId !== item.targetProjectId,
        );
        writeLocalProjects(next);
        return next;
      });
      setConfirmDeleteId(null);
    } catch (err) {
      setProjectError(
        err instanceof Error ? err.message : 'Failed to delete project folder.',
      );
    } finally {
      setBusyProjectId(null);
    }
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
    <div className="bg-[#0B0C0E] text-on-surface font-stitch-body antialiased">
      <div className="relative min-h-screen flex flex-col devsync-bg-image overflow-hidden">
        {/* Moving Monochrome Sync Network Canvas */}
        <canvas
          ref={canvasRef}
          id="devsync-dashboard-motion-bg"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 w-full h-full"
        />
        <div
          className="pointer-events-none fixed inset-0 z-0 devsync-grid-overlay"
          aria-hidden="true"
        />

        {/* Top Workspace Bar */}
        <header className="relative z-20 w-full h-14 px-gutter-lg border-b border-outline-variant bg-[#111317]/80 backdrop-blur-md flex items-center justify-between gap-gutter-md sticky top-0">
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
        <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12">
          {/* Explorer Sidebar */}
          <aside className="lg:col-span-3 min-h-[calc(100vh-3.5rem)] border-r border-outline-variant bg-[#101216]/75 backdrop-blur-md p-gutter-md flex flex-col gap-gutter-lg">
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
                {projectError && (
                  <p className="font-stitch-body text-[12px] leading-[17px] text-[#F28B82] px-2.5 py-1.5 rounded-[8px] bg-[#5C1B18]/40 border border-[#F28B82]/30">
                    {projectError}
                  </p>
                )}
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
                    {projects.map((item) => {
                      const isFolderOwner =
                        (!item.ownerId && !item.ownerEmail) ||
                        item.ownerId === localUser.userId ||
                        (Boolean(userEmail) &&
                          item.ownerEmail?.toLowerCase() ===
                            userEmail.toLowerCase());
                      const isRenaming = renamingId === item.id;
                      const isConfirmingDelete = confirmDeleteId === item.id;
                      const isBusy = busyProjectId === item.id;

                      return (
                        <li
                          key={item.id}
                          className={`group rounded-[8px] ${
                            item.isNew ? 'bg-primary-container/40' : ''
                          } hover:bg-surface-container transition-colors duration-150`}
                        >
                          {isRenaming ? (
                            <div className="px-2 py-1.5 flex items-center gap-1.5">
                              <input
                                autoFocus
                                type="text"
                                value={renameDraft}
                                disabled={isBusy}
                                onFocus={(e) => e.currentTarget.select()}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleRenameProject(item);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setRenamingId(null);
                                  }
                                }}
                                className="flex-1 min-w-0 px-2 py-1 rounded-[6px] bg-surface-container-lowest border border-primary text-on-surface font-stitch-mono text-[12px] leading-[18px] outline-none"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                title="Save folder name"
                                onClick={() => void handleRenameProject(item)}
                                className="p-1 rounded-[6px] text-[#81C995] hover:bg-surface-container-low cursor-pointer disabled:opacity-50"
                              >
                                <span className="material-symbols-outlined text-[16px]">
                                  check
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                title="Cancel rename"
                                onClick={() => setRenamingId(null)}
                                className="p-1 rounded-[6px] text-on-surface-variant hover:text-on-surface cursor-pointer disabled:opacity-50"
                              >
                                <span className="material-symbols-outlined text-[16px]">
                                  close
                                </span>
                              </button>
                            </div>
                          ) : isConfirmingDelete ? (
                            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
                              <span className="font-stitch-body text-[12px] text-[#FAD2CF] truncate">
                                Delete "{item.name}"?
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeleteProject(item)}
                                  className="px-2 py-0.5 rounded-[6px] bg-[#5C1B18] text-[#FAD2CF] hover:bg-[#7A2521] font-stitch-label text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {isBusy ? 'Deleting...' : 'Delete'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-0.5 rounded-[6px] border border-outline-variant text-on-surface-variant hover:text-on-surface font-stitch-label text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="px-2.5 py-2 flex items-center justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/workspace/${item.targetProjectId}`)
                                }
                                className="flex-1 min-w-0 text-left flex items-center justify-between gap-gutter-sm cursor-pointer"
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

                              {isFolderOwner && (
                                <div className="flex items-center gap-0.5 shrink-0 opacity-75 group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    title={`Rename ${item.name}`}
                                    aria-label={`Rename ${item.name}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setProjectError(null);
                                      setConfirmDeleteId(null);
                                      setRenameDraft(item.name);
                                      setRenamingId(item.id);
                                    }}
                                    className="p-1 rounded-[6px] text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[15px]">
                                      edit
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    title={`Delete ${item.name}`}
                                    aria-label={`Delete ${item.name}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setProjectError(null);
                                      setRenamingId(null);
                                      setConfirmDeleteId(item.id);
                                    }}
                                    className="p-1 rounded-[6px] text-on-surface-variant hover:text-[#F28B82] hover:bg-[#5C1B18]/40 cursor-pointer"
                                  >
                                    <span className="material-symbols-outlined text-[15px]">
                                      delete
                                    </span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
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
              <article className="h-full rounded-[12px] bg-[#14171D]/88 backdrop-blur-sm border border-[#2B303C] hover:border-white/25 p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm transition-colors duration-150">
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
                className="h-full rounded-[12px] bg-[#14171D]/88 backdrop-blur-sm border border-[#2B303C] p-gutter-lg flex flex-col justify-between gap-gutter-md cursor-pointer hover:border-white/35 hover:bg-[#191D25]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-150 ease-out"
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
                className="h-full rounded-[12px] bg-[#14171D]/88 backdrop-blur-sm border border-[#2B303C] p-gutter-lg flex flex-col justify-between gap-gutter-md cursor-pointer hover:border-white/35 hover:bg-[#191D25]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-150 ease-out"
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
              {modalMode !== 'project' && projects.length > 0 && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold text-on-surface">
                    Target project
                  </span>
                  <select
                    value={targetProjectSlug}
                    onChange={(e) => setTargetProjectSlug(e.target.value)}
                    disabled={modalBusy}
                    className="w-full px-3.5 py-2.5 rounded-[8px] border border-outline-variant bg-surface-container-lowest text-on-surface font-stitch-mono text-[13px] leading-[20px] font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.targetProjectId}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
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
                  disabled={modalBusy}
                  value={modalInput}
                  onChange={(e) => setModalInput(e.target.value)}
                  placeholder={currentConfig.placeholder}
                  className="w-full px-3.5 py-2.5 rounded-[8px] border border-outline-variant bg-surface-container-lowest text-on-surface font-stitch-mono text-[13px] leading-[20px] font-medium placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none disabled:opacity-50"
                />
              </label>
              {modalError && (
                <p className="font-stitch-body text-[12px] text-[#FAD2CF] bg-[#5C1B18]/40 border border-[#F28B82]/40 rounded-[6px] px-2.5 py-1.5">
                  {modalError}
                </p>
              )}
              <div className="flex items-center justify-end gap-gutter-sm">
                <button
                  id="cancel-modal"
                  type="button"
                  disabled={modalBusy}
                  onClick={() => setModalOpen(false)}
                  className="px-gutter-md py-2 rounded-[8px] border border-outline-variant text-on-surface font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold hover:bg-surface-container-low cursor-pointer disabled:opacity-50"
                >
                  <span>Cancel</span>
                </button>
                <button
                  type="submit"
                  disabled={modalBusy}
                  className="px-gutter-md py-2 rounded-[8px] bg-primary text-on-primary font-stitch-label text-[12px] leading-[16px] tracking-[0.2px] font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  <span id="modal-submit-label">
                    {modalBusy ? 'Creating...' : currentConfig.submit}
                  </span>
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
              ownerId: 'shared',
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
