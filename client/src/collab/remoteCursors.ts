import type * as Monaco from 'monaco-editor';
import * as Y from 'yjs';
import type { Awareness } from 'y-protocols/awareness';
import {
  clearRemoteCursorStyles,
  syncRemoteCursorStyles,
} from '@/collab/yjsClient';

interface RelativeSelectionState {
  anchor: unknown;
  head: unknown;
  headLine?: number;
  headColumn?: number;
}

interface RemoteWidgetEntry {
  widget: Monaco.editor.IContentWidget;
  domNode: HTMLDivElement;
  caretEl: HTMLDivElement;
  labelEl: HTMLDivElement;
  position: Monaco.IPosition;
  lastName: string;
  lastColor: string;
}

function clampPositionToModel(
  model: Monaco.editor.ITextModel,
  lineNumber: number,
  column: number,
): Monaco.IPosition {
  const safeLine = Math.max(1, Math.min(lineNumber, model.getLineCount()));
  const safeCol = Math.max(1, Math.min(column, model.getLineMaxColumn(safeLine)));
  return { lineNumber: safeLine, column: safeCol };
}

function buildCaretWidget(
  clientId: number,
  name: string,
  color: string,
  position: Monaco.IPosition,
): RemoteWidgetEntry {
  const domNode = document.createElement('div');
  domNode.className = 'devsync-remote-cursor-widget';
  domNode.style.pointerEvents = 'none';
  domNode.style.position = 'relative';
  domNode.style.width = '0px';
  domNode.style.height = '21px';
  domNode.style.zIndex = '40';

  const caretEl = document.createElement('div');
  caretEl.style.pointerEvents = 'none';
  caretEl.style.position = 'absolute';
  caretEl.style.left = '0px';
  caretEl.style.top = '0px';
  caretEl.style.width = '2px';
  caretEl.style.height = '21px';
  caretEl.style.backgroundColor = color;
  caretEl.style.borderRadius = '1px';

  const labelEl = document.createElement('div');
  labelEl.textContent = name;
  labelEl.style.pointerEvents = 'none';
  labelEl.style.position = 'absolute';
  labelEl.style.left = '0px';
  labelEl.style.top = position.lineNumber === 1 ? '21px' : '-16px';
  labelEl.style.backgroundColor = color;
  labelEl.style.color = '#ffffff';
  labelEl.style.fontFamily = "'Spline Sans', 'Inter', sans-serif";
  labelEl.style.fontSize = '11px';
  labelEl.style.fontWeight = '600';
  labelEl.style.lineHeight = '1';
  labelEl.style.padding = '2px 6px';
  labelEl.style.borderRadius = '4px';
  labelEl.style.whiteSpace = 'nowrap';
  labelEl.style.boxShadow = '0 1px 4px rgba(0, 0, 0, 0.45)';

  domNode.appendChild(caretEl);
  domNode.appendChild(labelEl);

  let currentPosition = position;

  const widget: Monaco.editor.IContentWidget = {
    getId: () => `devsync.remoteCursor.${clientId}`,
    getDomNode: () => domNode,
    getPosition: () => ({
      position: currentPosition,
      preference: [0], // monaco.editor.ContentWidgetPositionPreference.EXACT
    }),
  };

  return {
    widget,
    domNode,
    caretEl,
    labelEl,
    lastName: name,
    lastColor: color,
    get position() {
      return currentPosition;
    },
    set position(next: Monaco.IPosition) {
      currentPosition = next;
    },
  };
}

/**
 * Bind local cursor/selection updates to Yjs awareness and render each remote
 * collaborator's caret, name pill, and line/selection highlight using Monaco widgets.
 * Idle peers remain pinned at their exact line/column until they explicitly move or type.
 */
export function attachRemoteCursors(
  editor: Monaco.editor.IStandaloneCodeEditor,
  monaco: typeof Monaco,
  ydoc: Y.Doc,
  ytext: Y.Text,
  model: Monaco.editor.ITextModel,
  awareness: Awareness,
  isApplyingRemote: () => boolean,
  getLocalUserId?: () => string | undefined,
): () => void {
  const widgets = new Map<number, RemoteWidgetEntry>();
  const decorations = editor.createDecorationsCollection([]);
  let lastDecorationSignature = '';

  const publishSelection = () => {
    if (isApplyingRemote() || editor.getModel() !== model) return;
    const sel = editor.getSelection();
    if (!sel) return;

    const headPos = sel.getPosition();
    const anchorOffset = model.getOffsetAt(sel.getSelectionStart());
    const headOffset = model.getOffsetAt(headPos);

    awareness.setLocalStateField('selection', {
      anchor: Y.createRelativePositionFromTypeIndex(ytext, anchorOffset, -1),
      head: Y.createRelativePositionFromTypeIndex(ytext, headOffset, -1),
      headLine: headPos.lineNumber,
      headColumn: headPos.column,
    });
  };

  const renderRemoteCursors = () => {
    if (editor.getModel() !== model) return;

    const localUserId = getLocalUserId?.();
    syncRemoteCursorStyles(awareness, ydoc.clientID, localUserId);

    const activeIds = new Set<number>();
    const nextDecorations: Monaco.editor.IModelDeltaDecoration[] = [];
    const decorationParts: string[] = [];

    // Deduplicate remote awareness entries per userId so a refreshed tab never leaves a ghost self-cursor
    const latestClientByUser = new Map<string, number>();
    awareness.getStates().forEach((state, clientId) => {
      if (clientId === ydoc.clientID) return;
      const typed = state as { user?: { userId?: unknown; name?: unknown }; status?: unknown };
      const remoteUserId =
        typeof typed.user?.userId === 'string' && typed.user.userId
          ? typed.user.userId
          : null;
      if (localUserId && remoteUserId === localUserId) return;
      const dedupeKey = remoteUserId || `client-${clientId}`;
      const prevClientId = latestClientByUser.get(dedupeKey);
      if (
        prevClientId === undefined ||
        typed.status === 'typing' ||
        clientId > prevClientId
      ) {
        latestClientByUser.set(dedupeKey, clientId);
      }
    });
    const allowedClientIds = new Set(latestClientByUser.values());

    awareness.getStates().forEach((state, clientId) => {
      if (clientId === ydoc.clientID || !allowedClientIds.has(clientId)) return;

      const typedState = state as {
        user?: { userId?: unknown; name?: unknown; color?: unknown };
        status?: unknown;
        selection?: RelativeSelectionState;
      };
      const rawName =
        typeof typedState.user?.name === 'string' && typedState.user.name.trim()
          ? typedState.user.name.trim()
          : null;
      if (!rawName) return;

      const isTyping = typedState.status === 'typing';
      const name = isTyping ? `${rawName} · typing` : rawName;

      const color =
        typeof typedState.user?.color === 'string' &&
        /^#[0-9a-fA-F]{6}$/.test(typedState.user.color)
          ? typedState.user.color
          : '#818CF8';

      const selection = typedState.selection;
      if (!selection?.anchor || !selection?.head) return;

      let headPos: Monaco.IPosition | null = null;
      let anchorPos: Monaco.IPosition | null = null;
      let hasRangeSelection = false;

      if (
        !isTyping &&
        typeof selection.headLine === 'number' &&
        typeof selection.headColumn === 'number'
      ) {
        // Keep idle peers pinned where they placed their cursor instead of shifting with others' edits.
        headPos = clampPositionToModel(
          model,
          selection.headLine,
          selection.headColumn,
        );
      } else {
        const anchorAbs = Y.createAbsolutePositionFromRelativePosition(
          selection.anchor as Y.RelativePosition,
          ydoc,
        );
        const headAbs = Y.createAbsolutePositionFromRelativePosition(
          selection.head as Y.RelativePosition,
          ydoc,
        );

        if (
          anchorAbs &&
          headAbs &&
          anchorAbs.type === ytext &&
          headAbs.type === ytext
        ) {
          const maxLen = model.getValueLength();
          const clampedAnchor = Math.max(0, Math.min(anchorAbs.index, maxLen));
          const clampedHead = Math.max(0, Math.min(headAbs.index, maxLen));
          anchorPos = model.getPositionAt(clampedAnchor);
          headPos = model.getPositionAt(clampedHead);
          hasRangeSelection = clampedAnchor !== clampedHead;
        } else if (
          typeof selection.headLine === 'number' &&
          typeof selection.headColumn === 'number'
        ) {
          headPos = clampPositionToModel(
            model,
            selection.headLine,
            selection.headColumn,
          );
        }
      }

      if (!headPos) return;
      activeIds.add(clientId);

      nextDecorations.push({
        range: new monaco.Range(headPos.lineNumber, 1, headPos.lineNumber, 1),
        options: {
          isWholeLine: true,
          className: `yRemoteLine yRemoteLine-${clientId}`,
        },
      });
      decorationParts.push(`L:${clientId}:${headPos.lineNumber}`);

      if (hasRangeSelection && anchorPos) {
        const anchorBefore =
          anchorPos.lineNumber < headPos.lineNumber ||
          (anchorPos.lineNumber === headPos.lineNumber &&
            anchorPos.column <= headPos.column);
        const startPos = anchorBefore ? anchorPos : headPos;
        const endPos = anchorBefore ? headPos : anchorPos;
        nextDecorations.push({
          range: new monaco.Range(
            startPos.lineNumber,
            startPos.column,
            endPos.lineNumber,
            endPos.column,
          ),
          options: {
            className: `yRemoteSelection yRemoteSelection-${clientId}`,
          },
        });
        decorationParts.push(
          `S:${clientId}:${startPos.lineNumber}:${startPos.column}:${endPos.lineNumber}:${endPos.column}`,
        );
      }

      const existing = widgets.get(clientId);
      if (existing) {
        const positionChanged =
          existing.position.lineNumber !== headPos.lineNumber ||
          existing.position.column !== headPos.column;

        if (existing.lastColor !== color) {
          existing.caretEl.style.backgroundColor = color;
          existing.labelEl.style.backgroundColor = color;
          existing.lastColor = color;
        }
        if (existing.lastName !== name) {
          existing.labelEl.textContent = name;
          existing.lastName = name;
        }
        if (positionChanged) {
          existing.position = headPos;
          existing.labelEl.style.top =
            headPos.lineNumber === 1 ? '21px' : '-16px';
          editor.layoutContentWidget(existing.widget);
        }
      } else {
        const entry = buildCaretWidget(clientId, name, color, headPos);
        widgets.set(clientId, entry);
        editor.addContentWidget(entry.widget);
      }
    });

    widgets.forEach((entry, clientId) => {
      if (!activeIds.has(clientId)) {
        editor.removeContentWidget(entry.widget);
        widgets.delete(clientId);
      }
    });

    const nextSignature = decorationParts.join('|');
    if (nextSignature !== lastDecorationSignature) {
      lastDecorationSignature = nextSignature;
      decorations.set(nextDecorations);
    }
  };

  const onCursorSelection = (e: Monaco.editor.ICursorSelectionChangedEvent) => {
    if (
      e.reason === monaco.editor.CursorChangeReason.RecoverFromMarkers ||
      e.reason === monaco.editor.CursorChangeReason.ContentFlush
    ) {
      return;
    }
    publishSelection();
  };

  const onYTextChange = (event: Y.YTextEvent) => {
    if (event.transaction.local) {
      publishSelection();
    }
    renderRemoteCursors();
  };

  const cursorDisposable = editor.onDidChangeCursorSelection(onCursorSelection);
  awareness.on('change', renderRemoteCursors);
  ytext.observe(onYTextChange);
  ydoc.on('afterAllTransactions', renderRemoteCursors);

  publishSelection();
  renderRemoteCursors();

  return () => {
    cursorDisposable.dispose();
    awareness.off('change', renderRemoteCursors);
    ytext.unobserve(onYTextChange);
    ydoc.off('afterAllTransactions', renderRemoteCursors);
    decorations.clear();
    widgets.forEach((entry) => editor.removeContentWidget(entry.widget));
    widgets.clear();
    clearRemoteCursorStyles();
  };
}
