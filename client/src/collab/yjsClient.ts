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

function escapeCssContent(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
}

/** Update injected CSS rules so each remote awareness client renders a colored cursor and name pill. */
export function syncRemoteCursorStyles(awareness: Awareness, localClientId: number): void {
  let styleEl = document.getElementById(CURSOR_STYLE_ELEMENT_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = CURSOR_STYLE_ELEMENT_ID;
    document.head.appendChild(styleEl);
  }

  const rules: string[] = [];
  awareness.getStates().forEach((state, clientId) => {
    if (clientId === localClientId) return;
    const user = (state as { user?: { name?: unknown; color?: unknown } }).user;
    const name = typeof user?.name === 'string' && user.name.trim() ? user.name.trim() : 'Peer';
    const color = sanitizeColor(user?.color);

    rules.push(`
      .yRemoteSelection-${clientId} {
        background-color: ${color}33;
      }
      .yRemoteSelectionHead-${clientId} {
        position: relative;
        border-left: 2px solid ${color};
        height: 100%;
        box-sizing: border-box;
      }
      .yRemoteSelectionHead-${clientId}::after {
        content: "${escapeCssContent(name)}";
        position: absolute;
        top: -17px;
        left: -2px;
        background-color: ${color};
        color: #ffffff;
        font-family: 'Inter', sans-serif;
        font-size: 10px;
        font-weight: 600;
        line-height: 1;
        padding: 2px 6px;
        border-radius: 3px;
        white-space: nowrap;
        pointer-events: none;
        z-index: 30;
      }
    `);
  });

  styleEl.textContent = rules.join('\n');
}

export function clearRemoteCursorStyles(): void {
  const styleEl = document.getElementById(CURSOR_STYLE_ELEMENT_ID);
  if (styleEl) styleEl.textContent = '';
}
