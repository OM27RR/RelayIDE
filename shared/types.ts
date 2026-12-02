export type SupportedLanguage =
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'c'
  | 'cpp'
  | 'java'
  | 'go'
  | 'rust';

export type CollaboratorRole = 'owner' | 'editor' | 'viewer';

export type FileNodeType = 'file' | 'folder';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarColor: string;
  createdAt: string;
}

export type CollaboratorInviteStatus = 'pending' | 'accepted';

export interface ProjectCollaborator {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  role: CollaboratorRole;
  status?: CollaboratorInviteStatus;
}

export interface PendingProjectInvite {
  projectId: string;
  projectSlug: string;
  projectName: string;
  ownerName: string;
  ownerEmail: string;
  role: CollaboratorRole;
  invitedAt: string;
}

export type FileNodeVisibility = 'shared' | 'private';

export interface FileNode {
  id: string;
  name: string;
  type: FileNodeType;
  parentId: string | null;
  language?: string;
  updatedAt: string;
  ownerId?: string;
  ownerName?: string;
  removedUserIds?: string[];
  visibility?: FileNodeVisibility;
}

export interface Project {
  id: string;
  name: string;
  language: SupportedLanguage;
  ownerId: string;
  collaborators: ProjectCollaborator[];
  createdAt: string;
  updatedAt: string;
}

export interface ExecutionRecord {
  id: string;
  projectId: string;
  userId: string;
  userName: string;
  language: SupportedLanguage;
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  createdAt: string;
}

export interface HealthResponse {
  status: 'ok';
  service: string;
  timestamp: string;
  database?: 'connected' | 'disconnected';
}

export type AiActionMode = 'chat' | 'explain' | 'fix' | 'refactor' | 'tests';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface AiChatContext {
  projectId?: string;
  filePath?: string;
  language?: string;
  fileContent?: string;
  selectedCode?: string;
  lastError?: string;
}

export interface AiChatRequest {
  mode: AiActionMode;
  prompt: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  context?: AiChatContext;
}

export interface AiChatResponse {
  reply: string;
  model: string;
}

export interface AiStatusResponse {
  configured: boolean;
  provider: 'openai';
  model: string;
}

export interface AiInlineCompleteRequest {
  filePath?: string;
  language?: string;
  prefix: string;
  suffix: string;
  lastError?: string;
}

export interface AiInlineCompleteResponse {
  completion: string;
  model: string;
}

export interface VoiceParticipant {
  userId: string;
  name: string;
  color: string;
  muted: boolean;
  speaking: boolean;
  isOwner?: boolean;
  mutedByOwner?: boolean;
}
