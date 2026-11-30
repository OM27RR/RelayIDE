import * as Y from 'yjs';
import type * as Monaco from 'monaco-editor';

interface SavedSelection {
  start: Y.RelativePosition;
  end: Y.RelativePosition;
  direction: Monaco.SelectionDirection;
}

const MONACO_INPUT_ORIGIN = Symbol('monaco-input');
const EOL_NORMALIZE_ORIGIN = Symbol('eol-normalize');

/** Strip stray \r characters from Y.Text so Windows CRLF never desyncs offsets from LF peers. */
function stripCarriageReturns(ytext: Y.Text, ydoc: Y.Doc): void {
  const raw = ytext.toString();
  if (!raw.includes('\r')) return;
  ydoc.transact(() => {
    for (let i = raw.length - 1; i >= 0; i -= 1) {
      if (raw[i] === '\r') {
        ytext.delete(i, 1);
      }
    }
  }, EOL_NORMALIZE_ORIGIN);
}

/**
 * Bind a Y.Text CRDT to a Monaco ITextModel using left-associated (assoc = -1)
 * relative positions and normalized LF line endings across Windows/macOS/Linux.
 */
export function bindYTextToMonaco(
  ytext: Y.Text,
  model: Monaco.editor.ITextModel,
  editor: Monaco.editor.IStandaloneCodeEditor,
  monaco: typeof Monaco,
): { destroy: () => void; isApplyingRemote: () => boolean } {
  const ydoc = ytext.doc!;
  let applyingRemote = false;
  let applyingLocal = false;
  let savedSelection: SavedSelection | null = null;
  let destroyed = false;

  model.setEOL(monaco.editor.EndOfLineSequence.LF);

  const beforeAllTransactions = () => {
    if (applyingLocal || editor.getModel() !== model) {
      savedSelection = null;
      return;
    }
    const sel = editor.getSelection();
    if (!sel) {
      savedSelection = null;
      return;
    }
    const startOffset = model.getOffsetAt(sel.getStartPosition());
    const endOffset = model.getOffsetAt(sel.getEndPosition());
    savedSelection = {
      start: Y.createRelativePositionFromTypeIndex(ytext, startOffset, -1),
      end: Y.createRelativePositionFromTypeIndex(ytext, endOffset, -1),
      direction: sel.getDirection(),
    };
  };

  const ytextObserver = (event: Y.YTextEvent) => {
    if (
      applyingLocal ||
      event.transaction.origin === MONACO_INPUT_ORIGIN ||
      model.isDisposed()
    ) {
      return;
    }

    if (event.transaction.origin !== EOL_NORMALIZE_ORIGIN && ytext.toString().includes('\r')) {
      queueMicrotask(() => {
        if (!destroyed) stripCarriageReturns(ytext, ydoc);
      });
    }

    applyingRemote = true;
    try {
      if (model.getEndOfLineSequence() !== monaco.editor.EndOfLineSequence.LF) {
        model.setEOL(monaco.editor.EndOfLineSequence.LF);
      }

      let index = 0;
      event.delta.forEach((op) => {
        if (op.retain !== undefined) {
          index += op.retain;
        } else if (op.insert !== undefined) {
          const pos = model.getPositionAt(index);
          const range = new monaco.Range(
            pos.lineNumber,
            pos.column,
            pos.lineNumber,
            pos.column,
          );
          const text = (typeof op.insert === 'string' ? op.insert : '').replace(/\r\n?/g, '\n');
          model.applyEdits([{ range, text }]);
          index += text.length;
        } else if (op.delete !== undefined) {
          const startPos = model.getPositionAt(index);
          const endPos = model.getPositionAt(index + op.delete);
          const range = new monaco.Range(
            startPos.lineNumber,
            startPos.column,
            endPos.lineNumber,
            endPos.column,
          );
          model.applyEdits([{ range, text: '' }]);
        }
      });

      if (savedSelection && editor.getModel() === model) {
        const startAbs = Y.createAbsolutePositionFromRelativePosition(
          savedSelection.start,
          ydoc,
        );
        const endAbs = Y.createAbsolutePositionFromRelativePosition(
          savedSelection.end,
          ydoc,
        );
        if (
          startAbs &&
          endAbs &&
          startAbs.type === ytext &&
          endAbs.type === ytext
        ) {
          const maxLen = model.getValueLength();
          const startPos = model.getPositionAt(Math.min(startAbs.index, maxLen));
          const endPos = model.getPositionAt(Math.min(endAbs.index, maxLen));
          editor.setSelection(
            monaco.Selection.createWithDirection(
              startPos.lineNumber,
              startPos.column,
              endPos.lineNumber,
              endPos.column,
              savedSelection.direction,
            ),
          );
        }
      }
    } finally {
      savedSelection = null;
      applyingRemote = false;
    }
  };

  stripCarriageReturns(ytext, ydoc);
  const initialValue = ytext.toString();
  if (model.getValue() !== initialValue) {
    applyingRemote = true;
    try {
      model.setValue(initialValue);
    } finally {
      applyingRemote = false;
    }
  }

  const contentDisposable = model.onDidChangeContent((event) => {
    if (applyingRemote) return;
    applyingLocal = true;
    try {
      ydoc.transact(() => {
        const sorted = [...event.changes].sort(
          (a, b) => b.rangeOffset - a.rangeOffset,
        );
        sorted.forEach((change) => {
          if (change.rangeLength > 0) {
            ytext.delete(change.rangeOffset, change.rangeLength);
          }
          if (change.text.length > 0) {
            const normalized = change.text.replace(/\r\n?/g, '\n');
            ytext.insert(change.rangeOffset, normalized);
          }
        });
      }, MONACO_INPUT_ORIGIN);
    } finally {
      applyingLocal = false;
    }
  });

  ydoc.on('beforeAllTransactions', beforeAllTransactions);
  ytext.observe(ytextObserver);

  const destroy = () => {
    if (destroyed) return;
    destroyed = true;
    contentDisposable.dispose();
    ydoc.off('beforeAllTransactions', beforeAllTransactions);
    ytext.unobserve(ytextObserver);
  };

  return {
    destroy,
    isApplyingRemote: () => applyingRemote,
  };
}
