import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  RotateCcw,
  Sparkles,
  Trash2,
  UserMinus,
} from 'lucide-react';
import type { FileNode, FileNodeType } from '@devsync/shared';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta } from '@/utils/languageMeta';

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
  const deleteNode = useWorkspaceStore((s) => s.deleteNode);

  const isFolder = node.type === 'folder';
  const isExpanded = expandedFolderIds.includes(node.id);
  const isActive = activeFileId === node.id;
  const canDelete =
    role !== 'viewer' && (!node.ownerId || node.ownerId === localUser.userId);
  const children = isFolder
    ? sortNodes(
        files.filter(
          (f) =>
            f.parentId === node.id &&
            !f.removedUserIds?.includes(localUser.userId),
        ),
      )
    : [];
  const meta = !isFolder ? getLanguageMeta(node.name) : null;

  return (
    <div>
      <div
        onClick={() => (isFolder ? toggleFolder(node.id) : openFile(node.id))}
        style={{ paddingLeft: `${depth * 14 + 10}px` }}
        className={`group h-7 pr-2 flex items-center justify-between text-xs cursor-pointer transition-colors ${
          isActive
            ? 'bg-[#1A1F29] text-[#E6EDF3] border-r-2 border-[#6366F1]'
            : 'text-[#8B949E] hover:bg-[#161920] hover:text-[#E6EDF3]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {isFolder ? (
            <>
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#6E7681]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#6E7681]" />
              )}
              {isExpanded ? (
                <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[#8B949E]" />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0 text-[#8B949E]" />
              )}
            </>
          ) : (
            <span
              className={`w-6 text-[9px] font-mono font-semibold shrink-0 text-center ${meta?.badgeColorClass}`}
            >
              {meta?.badgeText}
            </span>
          )}
          <span className="truncate">{node.name}</span>
        </div>

        {canDelete && (
          <button
            type="button"
            title={`Delete ${node.name}`}
            onClick={(e) => {
              e.stopPropagation();
              deleteNode(node.id);
            }}
            className="opacity-0 group-hover:opacity-100 p-0.5 text-[#6E7681] hover:text-rose-400 transition-opacity cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        )}
      </div>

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
  const onlinePeers = useWorkspaceStore((s) => s.onlinePeers);
  const collaborators = useWorkspaceStore((s) => s.collaborators);
  const role = useWorkspaceStore((s) => s.role);
  const createNode = useWorkspaceStore((s) => s.createNode);
  const openFile = useWorkspaceStore((s) => s.openFile);
  const removeMemberFromFile = useWorkspaceStore((s) => s.removeMemberFromFile);
  const restoreMemberToFile = useWorkspaceStore((s) => s.restoreMemberToFile);
  const claimFileOwnership = useWorkspaceStore((s) => s.claimFileOwnership);

  const [creatingType, setCreatingType] = useState<FileNodeType | null>(null);
  const [draftName, setDraftName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  if (!sidebarOpen) return null;

  const accessibleFiles = files.filter(
    (f) => !f.removedUserIds?.includes(localUser.userId),
  );
  const activeFile = accessibleFiles.find((f) => f.id === activeFileId) ?? null;
  const isActiveFileOwner = Boolean(
    activeFile && activeFile.ownerId === localUser.userId,
  );
  const rootNodes = sortNodes(
    accessibleFiles.filter((f) => f.parentId === null),
  );

  const submitDraft = () => {
    if (creatingType && draftName.trim()) {
      createNode(draftName, creatingType, null);
    }
    setCreatingType(null);
    setDraftName('');
  };

  return (
    <aside className="w-60 shrink-0 border-r border-[#1F242D] bg-[#101217] flex flex-col select-none">
      {activityTab === 'explorer' && (
        <>
          <div className="h-9 px-3 flex items-center justify-between border-b border-[#1F242D]/60">
            <span className="text-[11px] font-semibold tracking-wider text-[#7D8590]">
              EXPLORER
            </span>
            {role !== 'viewer' && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="New File"
                  onClick={() => {
                    setCreatingType('file');
                    setDraftName('');
                  }}
                  className="p-1 rounded text-[#7D8590] hover:text-[#E6EDF3] hover:bg-[#1A1F29] cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="New Folder"
                  onClick={() => {
                    setCreatingType('folder');
                    setDraftName('');
                  }}
                  className="p-1 rounded text-[#7D8590] hover:text-[#E6EDF3] hover:bg-[#1A1F29] cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {creatingType && (
            <div className="p-2 border-b border-[#1F242D]">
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
                className="w-full px-2 py-1 rounded bg-[#0D0F12] border border-[#6366F1] text-xs text-[#E6EDF3] outline-none font-mono"
              />
            </div>
          )}

          <div className="flex-1 overflow-y-auto py-1">
            {rootNodes.length === 0 && !creatingType ? (
              <div className="px-3 py-6 text-center space-y-2.5">
                <p className="text-xs text-[#7D8590]">No files in workspace yet.</p>
                {role !== 'viewer' && (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingType('file');
                        setDraftName('');
                      }}
                      className="px-2.5 py-1 rounded bg-[#161920] border border-[#1F242D] hover:border-[#30363D] text-[11px] text-[#E6EDF3] cursor-pointer"
                    >
                      + New File
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingType('folder');
                        setDraftName('');
                      }}
                      className="px-2.5 py-1 rounded bg-[#161920] border border-[#1F242D] hover:border-[#30363D] text-[11px] text-[#E6EDF3] cursor-pointer"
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
        </>
      )}

      {activityTab === 'search' && (
        <div className="flex flex-col h-full">
          <div className="h-9 px-3 flex items-center border-b border-[#1F242D]/60">
            <span className="text-[11px] font-semibold tracking-wider text-[#7D8590]">
              SEARCH FILES
            </span>
          </div>
          <div className="p-2">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter files..."
              className="w-full px-2.5 py-1.5 rounded bg-[#0D0F12] border border-[#1F242D] focus:border-[#6366F1] text-xs text-[#E6EDF3] outline-none"
            />
          </div>
          <div className="flex-1 overflow-y-auto px-1">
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
                  className="w-full px-2.5 py-1.5 text-left text-xs text-[#8B949E] hover:bg-[#161920] hover:text-[#E6EDF3] rounded cursor-pointer truncate"
                >
                  {file.name}
                </button>
              ))}
          </div>
        </div>
      )}

      {activityTab === 'collaborators' && (
        <div className="flex flex-col h-full">
          <div className="h-9 px-3 flex items-center justify-between border-b border-[#1F242D]/60">
            <span className="text-[11px] font-semibold tracking-wider text-[#7D8590]">
              ACTIVE NOW ({onlinePeers.length || collaborators.length})
            </span>
          </div>

          {activeFile && (
            <div className="px-3 py-2 border-b border-[#1F242D]/60 bg-[#0D0F12]/60 flex items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0">
                <div className="font-mono text-[#E6EDF3] truncate">
                  {activeFile.name}
                </div>
                <div className="text-[#7D8590] truncate">
                  {activeFile.ownerName
                    ? `Owner: ${activeFile.ownerName}`
                    : 'No owner assigned'}
                </div>
              </div>
              {!activeFile.ownerId && (
                <button
                  type="button"
                  onClick={() => claimFileOwnership(activeFile.id)}
                  className="px-2 py-0.5 rounded bg-[#6366F1] hover:bg-[#5558E6] text-[10px] font-medium text-white shrink-0 cursor-pointer"
                >
                  Claim Owner
                </button>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {onlinePeers.length > 0
              ? onlinePeers.map((peer) => {
                  const viewing = accessibleFiles.find(
                    (f) => f.id === peer.activeFileId,
                  )?.name;
                  const isPeerOwner =
                    activeFile && activeFile.ownerId === peer.userId;
                  const isRemoved = Boolean(
                    activeFile?.removedUserIds?.includes(peer.userId),
                  );
                  const canRemove =
                    Boolean(activeFile) &&
                    isActiveFileOwner &&
                    peer.userId !== localUser.userId &&
                    !isRemoved;

                  return (
                    <div
                      key={peer.clientId}
                      className="p-2 rounded-md bg-[#14171E] border border-[#1F242D] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: peer.color }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-[#E6EDF3] truncate">
                              {peer.name}
                            </span>
                            {peer.typingStatus === 'typing' && (
                              <span className="text-[10px] text-emerald-400 font-mono">
                                typing...
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[#7D8590] truncate">
                            {isRemoved
                              ? 'Removed from this file'
                              : viewing
                                ? `Editing ${viewing}${
                                    peer.lineNumber
                                      ? ` · Ln ${peer.lineNumber}, Col ${peer.column ?? 1}`
                                      : ''
                                  }`
                                : 'Idle in workspace'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] ${
                            isPeerOwner
                              ? 'bg-[#6366F1]/20 text-[#A5B4FC]'
                              : 'bg-[#1F242D] text-[#C9D1D9]'
                          }`}
                        >
                          {activeFile
                            ? isPeerOwner
                              ? 'Owner'
                              : 'Member'
                            : peer.role}
                        </span>

                        {canRemove && activeFile && (
                          <button
                            type="button"
                            title={`Remove ${peer.name} from ${activeFile.name}`}
                            onClick={() =>
                              removeMemberFromFile(activeFile.id, peer.userId)
                            }
                            className="p-1 rounded text-[#8B949E] hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              : collaborators.map((c) => (
                  <div
                    key={c.userId}
                    className="p-2 rounded-md bg-[#14171E] border border-[#1F242D] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#E6EDF3] truncate">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-[#7D8590] truncate">{c.email}</div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-[#1F242D] text-[10px] capitalize text-[#C9D1D9]">
                      {c.role}
                    </span>
                  </div>
                ))}

            {activeFile &&
              isActiveFileOwner &&
              (activeFile.removedUserIds?.length ?? 0) > 0 && (
                <div className="pt-2 border-t border-[#1F242D]/60 space-y-1.5">
                  <div className="text-[10px] font-semibold tracking-wider text-[#7D8590] px-1">
                    REMOVED FROM {activeFile.name.toUpperCase()}
                  </div>
                  {activeFile.removedUserIds!.map((removedId) => {
                    const matched = onlinePeers.find((p) => p.userId === removedId);
                    const label = matched?.name || removedId;
                    return (
                      <div
                        key={removedId}
                        className="px-2 py-1.5 rounded bg-[#0D0F12] border border-[#1F242D] flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-[#8B949E] truncate">{label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            restoreMemberToFile(activeFile.id, removedId)
                          }
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#161920] border border-[#1F242D] text-[10px] text-[#C9D1D9] hover:text-white cursor-pointer"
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
      )}

      {activityTab === 'ai' && (
        <div className="p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#E6EDF3]">
            <Sparkles className="w-3.5 h-3.5 text-[#818CF8]" />
            <span>DevSync AI Assistant</span>
          </div>
          <p className="text-xs text-[#7D8590] leading-relaxed">
            Context-aware code explanation and debugging will connect here in Phase 3
            via the backend OpenAI service layer.
          </p>
        </div>
      )}
    </aside>
  );
}
