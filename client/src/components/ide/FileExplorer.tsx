import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Lock,
  Pencil,
  Trash2,
  Users,
} from 'lucide-react';
import type { FileNode, FileNodeType } from '@devsync/shared';
import { ActiveUsersPanel } from '@/components/ide/ActiveUsersPanel';
import { AiAssistantPane } from '@/components/ide/AiAssistantPane';
import { isNodeVisibleToUser, useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta } from '@/utils/languageMeta';
import { resolveOnlinePeers } from '@/utils/onlinePeers';

function sortNodes(nodes: FileNode[]): FileNode[] {
  return [...nodes].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function SidebarTreeNode({ node, depth }: { node: FileNode; depth: number }) {
  const files = useWorkspaceStore((s) => s.files);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const expandedFolderIds = useWorkspaceStore((s) => s.expandedFolderIds);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const role = useWorkspaceStore((s) => s.role);
  const toggleFolder = useWorkspaceStore((s) => s.toggleFolder);
  const openFile = useWorkspaceStore((s) => s.openFile);
  const createNode = useWorkspaceStore((s) => s.createNode);
  const toggleNodeVisibility = useWorkspaceStore((s) => s.toggleNodeVisibility);
  const renameNode = useWorkspaceStore((s) => s.renameNode);
  const deleteNode = useWorkspaceStore((s) => s.deleteNode);

  const [isRenaming, setIsRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState(node.name);
  const [creatingChildType, setCreatingChildType] =
    useState<FileNodeType | null>(null);
  const [childDraftName, setChildDraftName] = useState('');

  const isFolder = node.type === 'folder';
  const isExpanded = expandedFolderIds.includes(node.id);
  const isActive = activeFileId === node.id;
  const isNodeOwner = !node.ownerId || node.ownerId === localUser.userId;
  const canManageNode =
    role === 'owner' || (role === 'editor' && isNodeOwner);
  const isPrivate = node.visibility === 'private';
  const children = isFolder
    ? sortNodes(
        files.filter(
          (f) => f.parentId === node.id && isNodeVisibleToUser(f, localUser.userId),
        ),
      )
    : [];
  const meta = !isFolder ? getLanguageMeta(node.name) : null;

  const startChildCreate = (type: FileNodeType) => {
    if (role === 'viewer') return;
    if (!isExpanded) {
      toggleFolder(node.id);
    }
    setCreatingChildType(type);
    setChildDraftName('');
  };

  const submitChildDraft = () => {
    if (creatingChildType && childDraftName.trim()) {
      createNode(childDraftName, creatingChildType, node.id);
    }
    setCreatingChildType(null);
    setChildDraftName('');
  };

  return (
    <div>
      <div
        onClick={() => (isFolder ? toggleFolder(node.id) : openFile(node.id))}
        style={{ paddingLeft: `${depth * 14 + 10}px` }}
        className={`group h-7 pr-2 flex items-center justify-between text-xs cursor-pointer transition-colors ${
          isActive
            ? 'bg-surface-container-high text-primary font-medium border-r-2 border-primary'
            : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {isFolder ? (
            <>
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-outline" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-outline" />
              )}
              {isExpanded ? (
                <FolderOpen className="w-3.5 h-3.5 shrink-0 text-secondary" />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0 text-secondary" />
              )}
            </>
          ) : (
            <span
              className={`w-6 text-[9px] font-stitch-mono font-semibold shrink-0 text-center ${meta?.badgeColorClass}`}
            >
              {meta?.badgeText}
            </span>
          )}
          {isRenaming ? (
            <input
              autoFocus
              value={renameDraft}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.stopPropagation();
                  renameNode(node.id, renameDraft);
                  setIsRenaming(false);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setRenameDraft(node.name);
                  setIsRenaming(false);
                }
              }}
              onBlur={() => {
                renameNode(node.id, renameDraft);
                setIsRenaming(false);
              }}
              className="w-full px-1 py-0.5 rounded bg-surface-container-lowest border border-primary text-xs text-on-surface outline-none font-stitch-mono"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                if (!canManageNode) return;
                e.stopPropagation();
                setRenameDraft(node.name);
                setIsRenaming(true);
              }}
              title={
                canManageNode
                  ? `${node.name} (double-click to rename)`
                  : node.name
              }
              className="truncate font-stitch-mono text-[12px]"
            >
              {node.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {canManageNode && (
            <button
              type="button"
              title={
                isPrivate
                  ? 'Private (Only you) — click to share with all collaborators'
                  : 'Shared with all collaborators — click to make private'
              }
              onClick={(e) => {
                e.stopPropagation();
                toggleNodeVisibility(node.id);
              }}
              className={`p-0.5 transition-opacity cursor-pointer ${
                isPrivate
                  ? 'opacity-100 text-tertiary hover:opacity-80'
                  : 'opacity-50 group-hover:opacity-100 text-outline hover:text-success'
              }`}
            >
              {isPrivate ? (
                <Lock className="w-3 h-3" />
              ) : (
                <Users className="w-3 h-3" />
              )}
            </button>
          )}
          {isFolder && role !== 'viewer' && (
            <>
              <button
                type="button"
                title={`New file inside ${node.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  startChildCreate('file');
                }}
                className="opacity-70 group-hover:opacity-100 p-0.5 text-outline hover:text-on-surface transition-opacity cursor-pointer"
              >
                <FilePlus2 className="w-3 h-3" />
              </button>
              <button
                type="button"
                title={`New folder inside ${node.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  startChildCreate('folder');
                }}
                className="opacity-70 group-hover:opacity-100 p-0.5 text-outline hover:text-on-surface transition-opacity cursor-pointer"
              >
                <FolderPlus className="w-3 h-3" />
              </button>
            </>
          )}
          {canManageNode && !isRenaming && (
            <button
              type="button"
              title={`Rename ${node.name}`}
              onClick={(e) => {
                e.stopPropagation();
                setRenameDraft(node.name);
                setIsRenaming(true);
              }}
              className="opacity-60 group-hover:opacity-100 p-0.5 text-outline hover:text-on-surface transition-opacity cursor-pointer"
            >
              <Pencil className="w-3 h-3" />
            </button>
          )}
          {canManageNode && (
            <button
              type="button"
              title={`Delete ${node.name}`}
              onClick={(e) => {
                e.stopPropagation();
                deleteNode(node.id);
              }}
              className="opacity-60 group-hover:opacity-100 p-0.5 text-outline hover:text-error transition-opacity cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {isFolder && isExpanded && creatingChildType && (
        <div
          style={{ paddingLeft: `${(depth + 1) * 14 + 10}px` }}
          className="pr-2 py-1"
        >
          <input
            autoFocus
            value={childDraftName}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setChildDraftName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                submitChildDraft();
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setCreatingChildType(null);
              }
            }}
            onBlur={submitChildDraft}
            placeholder={
              creatingChildType === 'file'
                ? `File in ${node.name}...`
                : `Folder in ${node.name}...`
            }
            className="w-full px-2 py-0.5 rounded bg-surface-container-lowest border border-primary text-xs text-on-surface outline-none font-stitch-mono"
          />
        </div>
      )}

      {isFolder &&
        isExpanded &&
        children.map((child) => (
          <SidebarTreeNode key={child.id} node={child} depth={depth + 1} />
        ))}
    </div>
  );
}

export function FileExplorer() {
  const activityTab = useWorkspaceStore((s) => s.activityTab);
  const sidebarOpen = useWorkspaceStore((s) => s.sidebarOpen);
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const hasJoined = useWorkspaceStore((s) => s.hasJoined);
  const onlinePeers = useWorkspaceStore((s) => s.onlinePeers);
  const role = useWorkspaceStore((s) => s.role);
  const actualProjectRole = useWorkspaceStore((s) => s.actualProjectRole);
  const cursorPosition = useWorkspaceStore((s) => s.cursorPosition);
  const localTypingStatus = useWorkspaceStore((s) => s.localTypingStatus);
  const defaultNewFileVisibility = useWorkspaceStore(
    (s) => s.defaultNewFileVisibility,
  );
  const setDefaultNewFileVisibility = useWorkspaceStore(
    (s) => s.setDefaultNewFileVisibility,
  );
  const createNode = useWorkspaceStore((s) => s.createNode);
  const openFile = useWorkspaceStore((s) => s.openFile);

  const [creatingType, setCreatingType] = useState<FileNodeType | null>(null);
  const [draftName, setDraftName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeUsersExpanded, setActiveUsersExpanded] = useState(true);

  if (!sidebarOpen) return null;

  const accessibleFiles = files.filter((f) =>
    isNodeVisibleToUser(f, localUser.userId),
  );
  const rootNodes = sortNodes(
    accessibleFiles.filter((f) => f.parentId === null),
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

  const submitDraft = () => {
    if (creatingType && draftName.trim()) {
      createNode(draftName, creatingType, null);
    }
    setCreatingType(null);
    setDraftName('');
  };

  return (
    <aside
      className={`${
        activityTab === 'ai' ? 'w-80' : 'w-72'
      } shrink-0 border-r border-outline-variant bg-surface-container-low flex flex-col select-none overflow-hidden`}
    >
      {activityTab === 'explorer' && (
        <>
          <div className="h-10 px-3 flex items-center justify-between border-b border-outline-variant bg-surface-container-lowest shrink-0">
            <span className="font-stitch-label text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
              Explorer
            </span>
            {role !== 'viewer' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title={
                    defaultNewFileVisibility === 'shared'
                      ? 'New files: Shared with collaborators (click for Private)'
                      : 'New files: Private to you (click for Shared)'
                  }
                  onClick={() =>
                    setDefaultNewFileVisibility(
                      defaultNewFileVisibility === 'shared' ? 'private' : 'shared',
                    )
                  }
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer ${
                    defaultNewFileVisibility === 'private'
                      ? 'bg-surface-container-lowest border-tertiary/50 text-tertiary'
                      : 'bg-surface-container-lowest border-outline-variant text-success hover:border-outline'
                  }`}
                >
                  {defaultNewFileVisibility === 'private' ? (
                    <>
                      <Lock className="w-2.5 h-2.5" />
                      <span>Only Me</span>
                    </>
                  ) : (
                    <>
                      <Users className="w-2.5 h-2.5" />
                      <span>Shared</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  title="New File (root / outside folders)"
                  onClick={() => {
                    setCreatingType('file');
                    setDraftName('');
                  }}
                  className="p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="New Folder (root)"
                  onClick={() => {
                    setCreatingType('folder');
                    setDraftName('');
                  }}
                  className="p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {creatingType && (
            <div className="p-2 border-b border-outline-variant shrink-0">
              <input
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    e.stopPropagation();
                    submitDraft();
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setCreatingType(null);
                  }
                }}
                onBlur={submitDraft}
                placeholder={creatingType === 'file' ? 'e.g. main.py' : 'folder name'}
                className="w-full px-2 py-1 rounded bg-surface-container-lowest border border-primary text-xs text-on-surface outline-none font-stitch-mono"
              />
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto py-1.5">
            {rootNodes.length === 0 && !creatingType ? (
              <div className="px-3 py-6 text-center space-y-2.5">
                <p className="text-xs text-on-surface-variant">
                  No files in workspace yet.
                </p>
                {role !== 'viewer' && (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingType('file');
                        setDraftName('');
                      }}
                      className="px-2.5 py-1 rounded bg-surface-container-lowest border border-outline-variant hover:bg-surface-container hover:border-outline text-[11px] text-on-surface cursor-pointer"
                    >
                      + New File
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingType('folder');
                        setDraftName('');
                      }}
                      className="px-2.5 py-1 rounded bg-surface-container-lowest border border-outline-variant hover:bg-surface-container hover:border-outline text-[11px] text-on-surface cursor-pointer"
                    >
                      + Folder
                    </button>
                  </div>
                )}
              </div>
            ) : (
              rootNodes.map((node) => (
                <SidebarTreeNode key={node.id} node={node} depth={0} />
              ))
            )}
          </div>

          {/* Docked Stitch Active Users Section */}
          {activeUsersExpanded ? (
            <div className="h-[52%] min-h-[240px] max-h-[460px] flex flex-col shrink-0 relative">
              <button
                type="button"
                onClick={() => setActiveUsersExpanded(false)}
                title="Collapse Active users"
                className="absolute right-11 top-2.5 z-10 p-0.5 rounded text-outline hover:text-on-surface cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <ActiveUsersPanel compact />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setActiveUsersExpanded(true)}
              className="px-3 py-2.5 border-t border-outline-variant bg-surface-container-lowest flex items-center justify-between text-left hover:bg-surface-container transition-colors cursor-pointer shrink-0"
            >
              <span className="inline-flex items-center gap-1.5 font-stitch-label text-[12px] tracking-[0.06em] font-semibold text-on-surface-variant uppercase">
                <ChevronRight className="w-3.5 h-3.5 text-outline" />
                <span>Active users</span>
              </span>
              <span className="inline-flex items-center justify-center min-w-6 h-6 px-1.5 rounded-full bg-surface-container-high text-on-surface border border-outline-variant font-stitch-label text-[11px] font-semibold tabular-nums">
                {resolvedPeers.length}
              </span>
            </button>
          )}
        </>
      )}

      {activityTab === 'search' && (
        <div className="flex flex-col h-full">
          <div className="h-10 px-3 flex items-center border-b border-outline-variant bg-surface-container-lowest shrink-0">
            <span className="font-stitch-label text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase">
              Search files
            </span>
          </div>
          <div className="p-2.5">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter files..."
              className="w-full px-2.5 py-1.5 rounded bg-surface-container-lowest border border-outline-variant focus:border-primary text-xs text-on-surface placeholder:text-outline outline-none"
            />
          </div>
          <div className="flex-1 overflow-y-auto px-1.5">
            {accessibleFiles
              .filter(
                (f) =>
                  f.type === 'file' &&
                  f.name.toLowerCase().includes(searchQuery.toLowerCase()),
              )
              .map((file) => (
                <button
                  key={file.id}
                  type="button"
                  onClick={() => openFile(file.id)}
                  className="w-full px-2.5 py-1.5 text-left font-stitch-mono text-xs text-on-surface-variant hover:bg-surface-container hover:text-on-surface rounded cursor-pointer truncate"
                >
                  {file.name}
                </button>
              ))}
          </div>
        </div>
      )}

      {activityTab === 'collaborators' && <ActiveUsersPanel />}

      {activityTab === 'ai' && <AiAssistantPane />}
    </aside>
  );
}
