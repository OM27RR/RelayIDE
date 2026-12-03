import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Headphones,
  Lock,
  Mic,
  MicOff,
  Pencil,
  PhoneOff,
  RotateCcw,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import type { FileNode, FileNodeType } from '@devsync/shared';
import { AiAssistantPane } from '@/components/ide/AiAssistantPane';
import { isNodeVisibleToUser, useWorkspaceStore } from '@/stores/useWorkspaceStore';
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
            ? 'bg-[#1D2534] text-[#FFFFFF] font-medium border-r-2 border-[#34D399]'
            : 'text-[#E2E8F0] hover:bg-[#191F2C] hover:text-[#FFFFFF]'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {isFolder ? (
            <>
              {isExpanded ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#9AA0A6]" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#9AA0A6]" />
              )}
              {isExpanded ? (
                <FolderOpen className="w-3.5 h-3.5 shrink-0 text-[#BDC1C6]" />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0 text-[#BDC1C6]" />
              )}
            </>
          ) : (
            <span
              className={`w-6 text-[9px] font-mono font-semibold shrink-0 text-center ${meta?.badgeColorClass}`}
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
              className="w-full px-1 py-0.5 rounded bg-[#28292C] border border-[#F1F3F4] text-xs text-[#E8EAED] outline-none font-mono"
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
              className="truncate"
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
                  ? 'opacity-100 text-[#F59E0B] hover:text-[#FBBF24]'
                  : 'opacity-50 group-hover:opacity-100 text-[#9AA0A6] hover:text-[#81C995]'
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
                className="opacity-70 group-hover:opacity-100 p-0.5 text-[#9AA0A6] hover:text-[#E8EAED] transition-opacity cursor-pointer"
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
                className="opacity-70 group-hover:opacity-100 p-0.5 text-[#9AA0A6] hover:text-[#E8EAED] transition-opacity cursor-pointer"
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
              className="opacity-60 group-hover:opacity-100 p-0.5 text-[#9AA0A6] hover:text-[#E8EAED] transition-opacity cursor-pointer"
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
              className="opacity-60 group-hover:opacity-100 p-0.5 text-[#9AA0A6] hover:text-[#F28B82] transition-opacity cursor-pointer"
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
            className="w-full px-2 py-0.5 rounded bg-[#28292C] border border-[#F1F3F4] text-xs text-[#E8EAED] outline-none font-mono"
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
  const onlinePeers = useWorkspaceStore((s) => s.onlinePeers);
  const collaborators = useWorkspaceStore((s) => s.collaborators);
  const role = useWorkspaceStore((s) => s.role);
  const actualProjectRole = useWorkspaceStore((s) => s.actualProjectRole);
  const defaultNewFileVisibility = useWorkspaceStore(
    (s) => s.defaultNewFileVisibility,
  );
  const setDefaultNewFileVisibility = useWorkspaceStore(
    (s) => s.setDefaultNewFileVisibility,
  );
  const createNode = useWorkspaceStore((s) => s.createNode);
  const openFile = useWorkspaceStore((s) => s.openFile);
  const removeMemberFromFile = useWorkspaceStore((s) => s.removeMemberFromFile);
  const restoreMemberToFile = useWorkspaceStore((s) => s.restoreMemberToFile);
  const claimFileOwnership = useWorkspaceStore((s) => s.claimFileOwnership);
  const voiceJoined = useWorkspaceStore((s) => s.voiceJoined);
  const voiceMuted = useWorkspaceStore((s) => s.voiceMuted);
  const voiceMutedByOwner = useWorkspaceStore((s) => s.voiceMutedByOwner);
  const voiceConnecting = useWorkspaceStore((s) => s.voiceConnecting);
  const voiceError = useWorkspaceStore((s) => s.voiceError);
  const voicePeers = useWorkspaceStore((s) => s.voicePeers);
  const voiceActions = useWorkspaceStore((s) => s.voiceActions);

  const [creatingType, setCreatingType] = useState<FileNodeType | null>(null);
  const [draftName, setDraftName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  if (!sidebarOpen) return null;

  const accessibleFiles = files.filter((f) =>
    isNodeVisibleToUser(f, localUser.userId),
  );
  const activeFile = accessibleFiles.find((f) => f.id === activeFileId) ?? null;
  const isActiveFileOwner = Boolean(
    activeFile &&
      role !== 'viewer' &&
      (role === 'owner' || activeFile.ownerId === localUser.userId),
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
    <aside
      className={`${
        activityTab === 'ai' ? 'w-80' : 'w-60'
      } shrink-0 rounded-lg border border-[#2C3342] bg-[#10131A] flex flex-col select-none overflow-hidden`}
    >
      {activityTab === 'explorer' && (
        <>
          <div className="h-9 px-3 flex items-center justify-between border-b border-[#2C3342] bg-[#151923]">
            <span className="text-[11px] font-semibold tracking-wider text-[#F1F5F9]">
              EXPLORER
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
                      ? 'bg-[#28292C] border-[#F59E0B]/50 text-[#FBBF24]'
                      : 'bg-[#28292C] border-[#3C4043] text-[#81C995] hover:border-[#5F6368]'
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
                  className="p-1 rounded text-[#BDC1C6] hover:text-[#E8EAED] hover:bg-[#2D2E31] cursor-pointer"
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
                  className="p-1 rounded text-[#BDC1C6] hover:text-[#E8EAED] hover:bg-[#2D2E31] cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {creatingType && (
            <div className="p-2 border-b border-[#3C4043]">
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
                className="w-full px-2 py-1 rounded bg-[#28292C] border border-[#F1F3F4] text-xs text-[#E8EAED] outline-none font-mono"
              />
            </div>
          )}

          <div className="flex-1 overflow-y-auto py-1">
            {rootNodes.length === 0 && !creatingType ? (
              <div className="px-3 py-6 text-center space-y-2.5">
                <p className="text-xs text-[#BDC1C6]">No files in workspace yet.</p>
                {role !== 'viewer' && (
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingType('file');
                        setDraftName('');
                      }}
                      className="px-2.5 py-1 rounded bg-[#28292C] border border-[#3C4043] hover:bg-[#2D2E31] hover:border-[#9AA0A6] text-[11px] text-[#E8EAED] cursor-pointer"
                    >
                      + New File
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreatingType('folder');
                        setDraftName('');
                      }}
                      className="px-2.5 py-1 rounded bg-[#28292C] border border-[#3C4043] hover:bg-[#2D2E31] hover:border-[#9AA0A6] text-[11px] text-[#E8EAED] cursor-pointer"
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
          <div className="h-9 px-3 flex items-center border-b border-[#2C3342] bg-[#151923]">
            <span className="text-[11px] font-semibold tracking-wider text-[#F1F5F9]">
              SEARCH FILES
            </span>
          </div>
          <div className="p-2">
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter files..."
              className="w-full px-2.5 py-1.5 rounded bg-[#161B25] border border-[#2C3342] focus:border-[#34D399] text-xs text-[#FFFFFF] placeholder:text-[#94A3B8] outline-none"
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
                  className="w-full px-2.5 py-1.5 text-left text-xs text-[#BDC1C6] hover:bg-[#2D2E31] hover:text-[#E8EAED] rounded cursor-pointer truncate"
                >
                  {file.name}
                </button>
              ))}
          </div>
        </div>
      )}

      {activityTab === 'collaborators' && (
        <div className="flex flex-col h-full">
          <div className="h-9 px-3 flex items-center justify-between border-b border-[#2C3342] bg-[#151923]">
            <span className="text-[11px] font-semibold tracking-wider text-[#F1F5F9]">
              ACTIVE NOW ({onlinePeers.length || collaborators.length})
            </span>
          </div>

          {/* Real-time Voice Channel */}
          <div className="px-3 py-2.5 border-b border-[#2C3342] bg-[#131722] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#E8EAED]">
                <Headphones className="w-3.5 h-3.5 text-[#81C995]" />
                <span>Voice Channel</span>
              </div>
              {voiceJoined ? (
                <div className="flex items-center gap-1">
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
                    className={`px-2 py-0.5 rounded border text-[10px] ${
                      voiceMutedByOwner
                        ? 'bg-[#5C1B18]/70 border-[#F28B82]/40 text-[#FAD2CF] cursor-not-allowed'
                        : 'bg-[#28292C] border-[#3C4043] text-[#E8EAED] hover:bg-[#35363A] cursor-pointer'
                    }`}
                  >
                    {voiceMutedByOwner
                      ? 'Owner Muted'
                      : voiceMuted
                        ? 'Unmute'
                        : 'Mute'}
                  </button>
                  <button
                    type="button"
                    onClick={() => voiceActions?.leave()}
                    className="p-1 rounded bg-[#5C1B18]/70 text-[#FAD2CF] hover:bg-[#5C1B18] cursor-pointer"
                    title="Leave voice call"
                  >
                    <PhoneOff className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={voiceConnecting}
                  onClick={() => void voiceActions?.join()}
                  className="px-2 py-0.5 rounded bg-[#F1F3F4] hover:opacity-90 disabled:opacity-50 text-[10px] font-semibold text-[#202124] cursor-pointer"
                >
                  {voiceConnecting ? 'Connecting...' : 'Join Voice'}
                </button>
              )}
            </div>

            {voiceError && (
              <div className="text-[10px] text-[#F28B82]">{voiceError}</div>
            )}

            {voicePeers.length > 0 && (
              <div className="space-y-1">
                {voicePeers.map((vp) => {
                  const canModeratePeer =
                    actualProjectRole === 'owner' && vp.userId !== localUser.userId;
                  return (
                    <div
                      key={vp.userId}
                      className="flex items-center justify-between text-[11px] px-1.5 py-1 rounded bg-[#28292C] border border-[#3C4043] gap-1.5"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          style={{ backgroundColor: vp.color }}
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            vp.speaking ? 'ring-2 ring-[#81C995]' : ''
                          }`}
                        />
                        <span className="text-[#E8EAED] truncate">
                          {vp.name}
                          {vp.userId === localUser.userId ? ' (you)' : ''}
                        </span>
                        {vp.isOwner && (
                          <span className="px-1 py-0.2 rounded bg-[#35363A] text-[9px] text-[#F1F3F4] shrink-0">
                            Owner
                          </span>
                        )}
                      </span>

                      <span className="flex items-center gap-1 shrink-0">
                        {vp.mutedByOwner && (
                          <span
                            title="Muted by project owner"
                            className="text-[9px] text-[#F28B82]"
                          >
                            Locked
                          </span>
                        )}
                        {canModeratePeer ? (
                          <button
                            type="button"
                            onClick={() =>
                              voiceActions?.moderateMute(vp.userId, !vp.muted)
                            }
                            title={
                              vp.muted
                                ? `Unmute ${vp.name}`
                                : `Mute ${vp.name} (owner)`
                            }
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${
                              vp.muted
                                ? 'bg-[#5C1B18]/70 text-[#FAD2CF] hover:bg-[#5C1B18]'
                                : 'bg-[#303134] text-[#BDC1C6] hover:text-[#F28B82] hover:bg-[#5C1B18]/40'
                            }`}
                          >
                            {vp.muted ? (
                              <MicOff className="w-3 h-3" />
                            ) : (
                              <Mic
                                className={`w-3 h-3 ${
                                  vp.speaking ? 'text-[#81C995]' : ''
                                }`}
                              />
                            )}
                            <span>{vp.muted ? 'Unmute' : 'Mute'}</span>
                          </button>
                        ) : vp.muted ? (
                          <MicOff className="w-3 h-3 text-[#F28B82] shrink-0" />
                        ) : (
                          <Mic
                            className={`w-3 h-3 shrink-0 ${
                              vp.speaking ? 'text-[#81C995]' : 'text-[#9AA0A6]'
                            }`}
                          />
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {activeFile && (
            <div className="px-3 py-2 border-b border-[#3C4043] bg-[#28292C] flex items-center justify-between gap-2 text-[11px]">
              <div className="min-w-0">
                <div className="font-mono text-[#E8EAED] truncate">
                  {activeFile.name}
                </div>
                <div className="text-[#9AA0A6] truncate">
                  {activeFile.ownerName
                    ? `Owner: ${activeFile.ownerName}`
                    : 'No owner assigned'}
                </div>
              </div>
              {!activeFile.ownerId && role !== 'viewer' && (
                <button
                  type="button"
                  onClick={() => claimFileOwnership(activeFile.id)}
                  className="px-2 py-0.5 rounded bg-[#F1F3F4] hover:opacity-90 text-[10px] font-medium text-[#202124] shrink-0 cursor-pointer"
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
                      className="p-2 rounded-md bg-[#28292C] border border-[#3C4043] flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: peer.color }}
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-[#E8EAED] truncate">
                              {peer.name}
                            </span>
                            {peer.typingStatus === 'typing' && (
                              <span className="text-[10px] text-[#5BB974] font-mono">
                                typing...
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[#9AA0A6] truncate">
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
                          className={`px-1.5 py-0.5 rounded capitalize text-[10px] ${
                            peer.role === 'owner'
                              ? 'bg-[#35363A] text-[#F1F3F4] font-medium'
                              : 'bg-[#303134] text-[#BDC1C6]'
                          }`}
                        >
                          {peer.role}
                        </span>
                        {isPeerOwner && activeFile && (
                          <span
                            title="Created this file"
                            className="px-1 py-0.5 rounded bg-[#202124] border border-[#3C4043] text-[9px] text-[#9AA0A6]"
                          >
                            Author
                          </span>
                        )}

                        {canRemove && activeFile && (
                          <button
                            type="button"
                            title={`Remove ${peer.name} from ${activeFile.name}`}
                            onClick={() =>
                              removeMemberFromFile(activeFile.id, peer.userId)
                            }
                            className="p-1 rounded text-[#9AA0A6] hover:text-[#F28B82] hover:bg-[#5C1B18]/40 transition-colors cursor-pointer"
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
                    className="p-2 rounded-md bg-[#28292C] border border-[#3C4043] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#E8EAED] truncate">
                        {c.name}
                      </div>
                      <div className="text-[11px] text-[#9AA0A6] truncate">{c.email}</div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-[#303134] text-[10px] capitalize text-[#BDC1C6]">
                      {c.role}
                    </span>
                  </div>
                ))}

            {activeFile &&
              isActiveFileOwner &&
              (activeFile.removedUserIds?.length ?? 0) > 0 && (
                <div className="pt-2 border-t border-[#3C4043] space-y-1.5">
                  <div className="text-[10px] font-semibold tracking-wider text-[#9AA0A6] px-1">
                    REMOVED FROM {activeFile.name.toUpperCase()}
                  </div>
                  {activeFile.removedUserIds!.map((removedId) => {
                    const matched = onlinePeers.find((p) => p.userId === removedId);
                    const label = matched?.name || removedId;
                    return (
                      <div
                        key={removedId}
                        className="px-2 py-1.5 rounded bg-[#28292C] border border-[#3C4043] flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-[#BDC1C6] truncate">{label}</span>
                        <button
                          type="button"
                          onClick={() =>
                            restoreMemberToFile(activeFile.id, removedId)
                          }
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2D2E31] border border-[#3C4043] text-[10px] text-[#E8EAED] hover:bg-[#35363A] cursor-pointer"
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

      {activityTab === 'ai' && <AiAssistantPane />}
    </aside>
  );
}
