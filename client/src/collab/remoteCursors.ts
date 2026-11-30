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
}

interface RemoteWidgetEntry {
  widget: Monaco.editor.IContentWidget;
  domNode: HTMLDivElement;
  caretEl: HTMLDivElement;
  labelEl: HTMLDivElement;
  position: Monaco.IPosition;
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
  labelEl.style.fontFamily = "'Inter', sans-serif";
  labelEl.style.fontSize = '10px';
  labelEl.style.fontWeight = '600';
  labelEl.style.lineHeight = '1';
  labelEl.style.padding = '2px 6px';
  labelEl.style.borderRadius = '3px';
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
 */
export function attachRemoteCursors(
  editor: Monaco.editor.IStandaloneCodeEditor,
  monaco: typeof Monaco,
  ydoc: Y.Doc,
  ytext: Y.Text,
  model: Monaco.editor.ITextModel,
  awareness: Awareness,
  isApplyingRemote: () => boolean,
): () => void {
  const widgets = new Map<number, RemoteWidgetEntry>();
  const decorations = editor.createDecorationsCollection([]);

  const publishSelection = () => {
    if (isApplyingRemote() || editor.getModel() !== model) return;
    const sel = editor.getSelection();
    if (!sel) return;

    const anchorOffset = model.getOffsetAt(sel.getSelectionStart());
    const headOffset = model.getOffsetAt(sel.getPosition());

    awareness.setLocalStateField('selection', {
      anchor: Y.createRelativePositionFromTypeIndex(ytext, anchorOffset, -1),
      head: Y.createRelativePositionFromTypeIndex(ytext, headOffset, -1),
    });
  };

  const renderRemoteCursors = () => {
    if (editor.getModel() !== model) return;

    syncRemoteCursorStyles(awareness, ydoc.clientID);

    const activeIds = new Set<number>();
    const nextDecorations: Monaco.editor.IModelDeltaDecoration[] = [];

    awareness.getStates().forEach((state, clientId) => {
      if (clientId === ydoc.clientID) return;

      const typedState = state as {
        user?: { name?: unknown; color?: unknown };
        status?: unknown;
        selection?: RelativeSelectionState;
      };
      const rawName =
        typeof typedState.user?.name === 'string' && typedState.user.name.trim()
          ? typedState.user.name.trim()
          : null;
      if (!rawName) return;
      const name = typedState.status === 'typing' ? `${rawName} · typing` : rawName;

      const color =
        typeof typedState.user?.color === 'string' &&
        /^#[0-9a-fA-F]{6}$/.test(typedState.user.color)
          ? typedState.user.color
          : '#818CF8';

      const relAnchor = typedState.selection?.anchor;
      const relHead = typedState.selection?.head;
      if (!relAnchor || !relHead) return;

      const anchorAbs = Y.createAbsolutePositionFromRelativePosition(
        relAnchor as Y.RelativePosition,
        ydoc,
      );
      const headAbs = Y.createAbsolutePositionFromRelativePosition(
        relHead as Y.RelativePosition,
        ydoc,
      );

      if (
        !anchorAbs ||
        !headAbs ||
        anchorAbs.type !== ytext ||
        headAbs.type !== ytext
      ) {
        return;
      }

      const maxLen = model.getValueLength();
      const clampedAnchor = Math.max(0, Math.min(anchorAbs.index, maxLen));
      const clampedHead = Math.max(0, Math.min(headAbs.index, maxLen));

      const anchorPos = model.getPositionAt(clampedAnchor);
      const headPos = model.getPositionAt(clampedHead);
      activeIds.add(clientId);

      // Highlight the remote collaborator's active line subtly.
      nextDecorations.push({
        range: new monaco.Range(headPos.lineNumber, 1, headPos.lineNumber, 1),
        options: {
          isWholeLine: true,
          className: `yRemoteLine yRemoteLine-${clientId}`,
        },
      });

      // Highlight selected text if anchor !== head.
      if (clampedAnchor !== clampedHead) {
        const startPos = clampedAnchor < clampedHead ? anchorPos : headPos;
        const endPos = clampedAnchor < clampedHead ? headPos : anchorPos;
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
      }

      const existing = widgets.get(clientId);
      if (existing) {
        existing.position = headPos;
        existing.caretEl.style.backgroundColor = color;
        existing.labelEl.textContent = name;
        existing.labelEl.style.backgroundColor = color;
        existing.labelEl.style.top = headPos.lineNumber === 1 ? '21px' : '-16px';
        editor.layoutContentWidget(existing.widget);
      } else {
        const entry = buildCaretWidget(clientId, name, color, headPos);
        widgets.set(clientId, entry);
        editor.addContentWidget(entry.widget);
      }
    });

    // Remove widgets for disconnected peers or peers who cleared selection.
    widgets.forEach((entry, clientId) => {
      if (!activeIds.has(clientId)) {
        editor.removeContentWidget(entry.widget);
        widgets.delete(clientId);
      }
    });

    decorations.set(nextDecorations);
  };

  const onYTextChange = (event: Y.YTextEvent) => {
    if (event.transaction.local) {
      publishSelection();
    }
    renderRemoteCursors();
  };

  const cursorDisposable = editor.onDidChangeCursorSelection(publishSelection);
  awareness.on('change', renderRemoteCursors);
  ytext.observe(onYTextChange);
  ydoc.on('afterAllTransactions', renderRemoteCursors);

  // Broadcast initial cursor position immediately on join/open.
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
