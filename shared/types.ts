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

export interface ProjectCollaborator {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  role: CollaboratorRole;
}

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
