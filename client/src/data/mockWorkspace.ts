import type { ExecutionRecord, FileNode, ProjectCollaborator } from '@devsync/shared';

export const INITIAL_PROJECT = {
  id: 'devsync-workspace',
  name: 'AlgoLab',
};

export const INITIAL_COLLABORATORS: ProjectCollaborator[] = [
  {
    userId: 'user-du',
    name: 'Dev User',
    email: 'dev@devsync.io',
    avatarColor: '#6366F1',
    role: 'owner',
  },
];

export const INITIAL_FILES: FileNode[] = [];

export const INITIAL_FILE_CONTENTS: Record<string, string> = {};

export const INITIAL_EXECUTIONS: ExecutionRecord[] = [];
