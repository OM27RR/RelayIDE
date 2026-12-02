export const AUTH_TOKEN_STORAGE_KEY = 'devsync:auth-token';
export const AUTH_EMAIL_STORAGE_KEY = 'devsync:auth-email';

export function getApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return '';
}

export function getStoredAuthToken(): string | null {
  try {
    return (
      window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY) ||
      window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function getStoredAuthEmail(): string | null {
  try {
    return (
      window.sessionStorage.getItem(AUTH_EMAIL_STORAGE_KEY) ||
      window.localStorage.getItem(AUTH_EMAIL_STORAGE_KEY)
    );
  } catch {
    return null;
  }
}

export function saveAuthSession(
  email: string,
  token?: string,
  persistent?: boolean,
): void {
  try {
    const hasSessionToken = Boolean(
      window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY) ||
        window.sessionStorage.getItem(AUTH_EMAIL_STORAGE_KEY),
    );
    const usePersistent =
      persistent !== undefined ? persistent : !hasSessionToken;
    const target = usePersistent ? window.localStorage : window.sessionStorage;
    const other = usePersistent ? window.sessionStorage : window.localStorage;
    target.setItem(AUTH_EMAIL_STORAGE_KEY, email);
    other.removeItem(AUTH_EMAIL_STORAGE_KEY);
    if (token) {
      target.setItem(AUTH_TOKEN_STORAGE_KEY, token);
      other.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthSession(): void {
  try {
    window.sessionStorage.removeItem(AUTH_EMAIL_STORAGE_KEY);
    window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    window.localStorage.removeItem(AUTH_EMAIL_STORAGE_KEY);
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getStoredAuthToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
