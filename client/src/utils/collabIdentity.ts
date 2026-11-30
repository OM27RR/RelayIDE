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

export function pickColorForName(name: string): string {
  const clean = name.trim().toLowerCase();
  if (clean === 'om') return '#6366F1';
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) | 0;
  }
  return COLLAB_COLORS[Math.abs(hash) % COLLAB_COLORS.length];
}

export function buildLocalUser(name: string, color?: string): LocalCollabUser {
  const cleanName = name.trim();
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user';
  const uniqueSuffix = Math.random().toString(36).slice(2, 6);
  return {
    userId: `user-${slug}-${uniqueSuffix}`,
    name: cleanName,
    color: color || pickColorForName(cleanName),
  };
}

/** Return the tab's saved collaborator identity if already joined, otherwise null. */
export function getStoredLocalUser(): LocalCollabUser | null {
  const params = new URLSearchParams(window.location.search);
  const queryName = params.get('user')?.trim();
  const queryColor = params.get('color')?.trim();

  if (queryName) {
    const user = buildLocalUser(queryName, queryColor || undefined);
    saveLocalUser(user);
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

  return null;
}

export function saveLocalUser(user: LocalCollabUser): void {
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}
