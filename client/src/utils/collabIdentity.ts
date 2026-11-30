export interface LocalCollabUser {
  userId: string;
  name: string;
  color: string;
}

const STORAGE_KEY = 'devsync:collab-user';

export const COLLAB_COLORS = [
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#8B5CF6',
];

function pickColorForName(name: string): string {
  if (name.toLowerCase() === 'om') return '#6366F1';
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return COLLAB_COLORS[Math.abs(hash) % COLLAB_COLORS.length];
}

/** Resolve or initialize a per-tab collaborator identity (defaults to Om). */
export function getInitialLocalUser(): LocalCollabUser {
  const params = new URLSearchParams(window.location.search);
  const queryName = params.get('user')?.trim();
  const queryColor = params.get('color')?.trim();

  if (queryName) {
    const user: LocalCollabUser = {
      userId: `user-${queryName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'guest'}`,
      name: queryName,
      color: queryColor || pickColorForName(queryName),
    };
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    return user;
  }

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalCollabUser>;
      if (parsed.name && parsed.color && parsed.userId) {
        return parsed as LocalCollabUser;
      }
    }
  } catch {
    // Ignore invalid sessionStorage data
  }

  const fallback: LocalCollabUser = {
    userId: 'user-om',
    name: 'Om',
    color: '#6366F1',
  };
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(fallback));
  return fallback;
}

export function saveLocalUser(user: LocalCollabUser): void {
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}
