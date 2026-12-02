import type { Awareness } from 'y-protocols/awareness';

export type CollabConnectionStatus = 'connected' | 'connecting' | 'disconnected';

const CURSOR_STYLE_ELEMENT_ID = 'devsync-yjs-remote-cursors';

/** Build the Yjs WebSocket URL from VITE_WS_URL in production or Vite's /ws proxy locally. */
export function getYjsWsUrl(): string {
  const configured = import.meta.env.VITE_WS_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

function sanitizeColor(raw: unknown): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw;
  }
  return '#818CF8';
}

/** Update injected CSS rules for remote collaborator line highlights and text selections. */
export function syncRemoteCursorStyles(
  awareness: Awareness,
  localClientId: number,
  localUserId?: string,
): void {
  let styleEl = document.getElementById(CURSOR_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = CURSOR_STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
  }

  const rules: string[] = [];
  awareness.getStates().forEach((state, clientId) => {
    if (clientId === localClientId) return;
    const user = (state as { user?: { userId?: unknown; color?: unknown } }).user;
    if (localUserId && typeof user?.userId === 'string' && user.userId === localUserId) {
      return;
    }
    const color = sanitizeColor(user?.color);

    rules.push(`
      .yRemoteSelection-${clientId} {
        background-color: ${color}33;
      }
      .yRemoteLine-${clientId} {
        background-color: ${color}12;
        box-shadow: inset 2px 0 0 ${color}88;
      }
    `);
  });

  styleEl.textContent = rules.join('\n');
}

export function clearRemoteCursorStyles(): void {
  const styleEl = document.getElementById(CURSOR_STYLE_ELEMENT_ID);
  if (styleEl) styleEl.textContent = '';
}
