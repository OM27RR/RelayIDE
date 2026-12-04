import { useEffect, useMemo, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { IndexeddbPersistence } from 'y-indexeddb';
import { attachRemoteCursors } from '@/collab/remoteCursors';
import { bindYTextToMonaco } from '@/collab/yMonacoTextBinding';
import { getYjsWsUrl } from '@/collab/yjsClient';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { registerAiInlineCompletions } from '@/utils/aiInlineProvider';
import { registerBoilerplateProviders } from '@/utils/boilerplateSnippets';
import { validateModelSyntax } from '@/utils/languageDiagnostics';
import { getLanguageMeta } from '@/utils/languageMeta';

const TYPING_IDLE_MS = 1500;
const DIAGNOSTICS_DEBOUNCE_MS = 200;
const DIAGNOSTICS_OWNER = 'devsync-lang';

export function CodeEditor() {
  const projectId = useWorkspaceStore((s) => s.projectId);
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const role = useWorkspaceStore((s) => s.role);
  const localUser = useWorkspaceStore((s) => s.localUser);
  const hasJoined = useWorkspaceStore((s) => s.hasJoined);
  const liveCursorsEnabled = useWorkspaceStore((s) => s.liveCursorsEnabled);
  const updateFileContent = useWorkspaceStore((s) => s.updateFileContent);
  const setCursorPosition = useWorkspaceStore((s) => s.setCursorPosition);
  const setCollabStatus = useWorkspaceStore((s) => s.setCollabStatus);
  const setLocalTypingStatus = useWorkspaceStore((s) => s.setLocalTypingStatus);
  const setDiagnostics = useWorkspaceStore((s) => s.setDiagnostics);
  const setJumpToLineHandler = useWorkspaceStore((s) => s.setJumpToLineHandler);
  const setSelectedCode = useWorkspaceStore((s) => s.setSelectedCode);
  const setApplyEditorCodeHandler = useWorkspaceStore(
    (s) => s.setApplyEditorCodeHandler,
  );
  const hydratedContent = useWorkspaceStore((s) =>
    activeFileId ? s.fileContents[activeFileId] : undefined,
  );

  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const providerRef = useRef<WebsocketProvider | null>(null);
  const ytextRef = useRef<{
    fileId: string;
    ydoc: Y.Doc;
    ytext: Y.Text;
    ymeta: Y.Map<boolean>;
    idbSynced: boolean;
    providerSynced: boolean;
  } | null>(null);
  const [editorReady, setEditorReady] = useState(false);

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;

  const editorOptions = useMemo<Monaco.editor.IStandaloneEditorConstructionOptions>(
    () => ({
      readOnly: role === 'viewer',
      fontFamily: "'Sometype Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 13,
      lineHeight: 22,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      automaticLayout: true,
      padding: { top: 20 },
      smoothScrolling: true,
      renderLineHighlight: 'line',
      tabSize: 4,
      insertSpaces: true,
      quickSuggestions: { other: 'on', comments: 'off', strings: 'off' },
      tabCompletion: 'on',
      snippetSuggestions: 'top',
      inlineSuggest: { enabled: true },
    }),
    [role],
  );

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    registerBoilerplateProviders(monaco);
    registerAiInlineCompletions(monaco);

    monaco.editor.defineTheme('devsync-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '9AA0A6', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'E8EAED', fontStyle: 'bold' },
        { token: 'type', foreground: 'F1F3F4' },
        { token: 'identifier', foreground: 'BDC1C6' },
        { token: 'string', foreground: 'A8DAB5' },
        { token: 'number', foreground: 'FFB59A' },
        { token: 'delimiter', foreground: '9AA0A6' },
      ],
      colors: {
        'editor.background': '#000000',
        'editor.foreground': '#BDC1C6',
        'editor.lineHighlightBackground': '#28292C99',
        'editorLineNumber.foreground': '#9AA0A6',
        'editorLineNumber.activeForeground': '#F1F3F4',
        'editorCursor.foreground': '#F1F3F4',
        'editor.selectionBackground': '#3C404380',
        'editorGutter.background': '#000000',
      },
    });
    monaco.editor.setTheme('devsync-dark');
    void document.fonts?.ready.then(() => {
      monaco.editor.remeasureFonts();
    });

    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition({
        lineNumber: e.position.lineNumber,
        column: e.position.column,
      });
    });

    editor.onDidChangeCursorSelection(() => {
      const m = editor.getModel();
      const sel = editor.getSelection();
      if (!m || !sel || sel.isEmpty()) {
        setSelectedCode('');
        return;
      }
      setSelectedCode(m.getValueInRange(sel));
    });

    // Apply latest store role immediately on mount in case role changed while Monaco was loading.
    editor.updateOptions({
      readOnly: useWorkspaceStore.getState().role === 'viewer',
    });

    setEditorReady(true);
  };

  useEffect(() => {
    if (!editorReady) return;
    editorRef.current?.updateOptions({ readOnly: role === 'viewer' });
  }, [editorReady, role]);

  useEffect(() => {
    if (!editorReady || !activeFile) {
      setDiagnostics(0, null);
      setJumpToLineHandler(null);
      return;
    }
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const meta = getLanguageMeta(activeFile.name);
    // Include language extension in URI so TypeScript/JavaScript workers treat .ts/.js accurately.
    const modelUri = monaco.Uri.parse(`inmemory://devsync/${activeFile.id}/${activeFile.name}`);
    const existingModel = monaco.editor.getModel(modelUri);
    if (existingModel) existingModel.dispose();

    const model = monaco.editor.createModel('', meta.monacoLanguage, modelUri);
    // Force LF (\n) on all OSes so Windows CRLF (\r\n) never desyncs Yjs offsets from macOS/Linux.
    model.setEOL(monaco.editor.EndOfLineSequence.LF);
    editor.setModel(model);

    setJumpToLineHandler((lineNumber: number) => {
      editor.revealLineInCenter(lineNumber);
      editor.setPosition({ lineNumber, column: 1 });
      editor.focus();
    });

    setApplyEditorCodeHandler((code, mode) => {
      if (model.isDisposed()) return;
      const selection = editor.getSelection();
      const targetRange =
        mode === 'replaceSelection' && selection && !selection.isEmpty()
          ? selection
          : model.getFullModelRange();
      editor.pushUndoStop();
      editor.executeEdits('devsync-ai', [
        {
          range: targetRange,
          text: code,
          forceMoveMarkers: true,
        },
      ]);
      editor.pushUndoStop();
      editor.focus();
    });

    const room = `file:${projectId}:${activeFile.id}`;
    const ydoc = new Y.Doc();
    const idbPersistence = new IndexeddbPersistence(`editor-${room}`, ydoc);
    const ytext = ydoc.getText('monaco');
    const ymeta = ydoc.getMap<boolean>('meta');
    const docState = {
      fileId: activeFile.id,
      ydoc,
      ytext,
      ymeta,
      idbSynced: false,
      providerSynced: false,
    };
    ytextRef.current = docState;

    const provider = new WebsocketProvider(getYjsWsUrl(), room, ydoc);
    providerRef.current = provider;

    setCollabStatus('connecting');
    setLocalTypingStatus('idle');
    provider.awareness.setLocalStateField('status', 'idle');

    const { localUser: userState, hasJoined: joined } = useWorkspaceStore.getState();
    if (joined) {
      provider.awareness.setLocalStateField('user', {
        userId: userState.userId,
        name: userState.name,
        color: userState.color,
      });
    }

    const clearEditorAwareness = () => {
      provider.awareness.setLocalState(null);
    };
    window.addEventListener('beforeunload', clearEditorAwareness);

    const syncErrorBadge = () => {
      if (model.isDisposed()) return;
      const allMarkers = monaco.editor
        .getModelMarkers({ resource: model.uri })
        .filter((m) => m.severity === monaco.MarkerSeverity.Error);
      const firstLine =
        allMarkers.length > 0
          ? Math.min(...allMarkers.map((m) => m.startLineNumber))
          : null;
      setDiagnostics(allMarkers.length, firstLine);
    };

    const runDiagnostics = () => {
      if (model.isDisposed()) return;
      const customMarkers = validateModelSyntax(model, meta.supportedLanguage, monaco);
      monaco.editor.setModelMarkers(model, DIAGNOSTICS_OWNER, customMarkers);
      syncErrorBadge();
    };

    let diagTimer: number | undefined;
    const scheduleDiagnostics = () => {
      if (diagTimer !== undefined) window.clearTimeout(diagTimer);
      diagTimer = window.setTimeout(runDiagnostics, DIAGNOSTICS_DEBOUNCE_MS);
    };

    const markerDisposable = monaco.editor.onDidChangeMarkers((uris) => {
      if (uris.some((u) => u.toString() === model.uri.toString())) {
        syncErrorBadge();
      }
    });

    const diagContentDisposable = model.onDidChangeContent(scheduleDiagnostics);

    let idleTimer: number | undefined;

    let seedApplied = false;
    const applyPendingTemplateIfCreator = () => {
      if (seedApplied) return;
      const store = useWorkspaceStore.getState();
      const pending = store.pendingTemplates[activeFile.id];
      if (!pending) return;
      seedApplied = true;
      store.consumePendingTemplate(activeFile.id);
      if (ytext.length === 0 && !ymeta.get('seeded')) {
        ydoc.transact(() => {
          if (ytext.length === 0 && !ymeta.get('seeded')) {
            ymeta.set('seeded', true);
            ytext.insert(0, pending);
          }
        });
      }
    };

    const hydrateFromDbIfServerEmpty = () => {
      if (!docState.idbSynced || !docState.providerSynced) return;
      const store = useWorkspaceStore.getState();
      const persisted = store.fileContents[activeFile.id];
      if (!persisted) return;
      if (ytext.length === 0 && !ymeta.get('seeded')) {
        ydoc.transact(() => {
          if (ytext.length === 0 && !ymeta.get('seeded')) {
            ymeta.set('seeded', true);
            ytext.insert(0, persisted);
          }
        });
      }
    };

    idbPersistence.once('synced', () => {
      docState.idbSynced = true;
      if (ytext.length > 0) {
        updateFileContent(activeFile.id, ytext.toString());
      } else {
        applyPendingTemplateIfCreator();
        hydrateFromDbIfServerEmpty();
      }
    });

    const onSync = (isSynced: boolean) => {
      if (isSynced) {
        docState.providerSynced = true;
        if (ytext.length > 0) {
          updateFileContent(activeFile.id, ytext.toString());
        } else {
          hydrateFromDbIfServerEmpty();
        }
        runDiagnostics();
      }
    };

    const onStatus = ({ status }: { status: 'connected' | 'disconnected' | 'connecting' }) => {
      setCollabStatus(status);
    };

    const onTextChange = (_event: Y.YTextEvent, tr: Y.Transaction) => {
      updateFileContent(activeFile.id, ytext.toString());
      if (!tr.local) return;
      provider.awareness.setLocalStateField('status', 'typing');
      setLocalTypingStatus('typing');
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        provider.awareness.setLocalStateField('status', 'idle');
        setLocalTypingStatus('idle');
      }, TYPING_IDLE_MS);
    };

    provider.on('sync', onSync);
    provider.on('status', onStatus);
    ytext.observe(onTextChange);

    const binding = bindYTextToMonaco(ytext, model, editor, monaco);
    const detachCursors = attachRemoteCursors(
      editor,
      monaco,
      ydoc,
      ytext,
      model,
      provider.awareness,
      binding.isApplyingRemote,
      () => useWorkspaceStore.getState().localUser.userId,
    );

    runDiagnostics();

    return () => {
      window.removeEventListener('beforeunload', clearEditorAwareness);
      clearEditorAwareness();
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      if (diagTimer !== undefined) window.clearTimeout(diagTimer);
      setLocalTypingStatus('idle');
      setDiagnostics(0, null);
      setJumpToLineHandler(null);
      setApplyEditorCodeHandler(null);
      setSelectedCode('');
      ytextRef.current = null;
      markerDisposable.dispose();
      diagContentDisposable.dispose();
      detachCursors();
      ytext.unobserve(onTextChange);
      provider.off('sync', onSync);
      provider.off('status', onStatus);
      if (!model.isDisposed()) {
        monaco.editor.setModelMarkers(model, DIAGNOSTICS_OWNER, []);
        binding.destroy();
      }
      provider.destroy();
      void idbPersistence.destroy();
      ydoc.destroy();
      providerRef.current = null;
      if (editor.getModel() === model) {
        editor.setModel(null);
      }
      if (!model.isDisposed()) {
        model.dispose();
      }
    };
  }, [
    activeFile?.id,
    activeFile?.name,
    editorReady,
    projectId,
    setCollabStatus,
    setDiagnostics,
    setJumpToLineHandler,
    setApplyEditorCodeHandler,
    setSelectedCode,
    setLocalTypingStatus,
    updateFileContent,
  ]);

  useEffect(() => {
    const activeRef = ytextRef.current;
    if (!activeFile || !activeRef || activeRef.fileId !== activeFile.id) return;
    if (!activeRef.idbSynced || !activeRef.providerSynced) return;
    if (!hydratedContent || activeRef.ytext.length > 0 || activeRef.ymeta.get('seeded')) {
      return;
    }
    activeRef.ydoc.transact(() => {
      if (activeRef.ytext.length === 0 && !activeRef.ymeta.get('seeded')) {
        activeRef.ymeta.set('seeded', true);
        activeRef.ytext.insert(0, hydratedContent);
      }
    });
  }, [activeFile?.id, hydratedContent]);

  useEffect(() => {
    const provider = providerRef.current;
    if (!provider || !hasJoined) return;
    provider.awareness.setLocalStateField('user', {
      userId: localUser.userId,
      name: localUser.name,
      color: localUser.color,
    });
  }, [hasJoined, localUser.userId, localUser.name, localUser.color]);

  return (
    <div
      className={`relative flex-1 min-h-0 bg-black ${
        liveCursorsEnabled ? '' : 'hide-remote-cursors'
      }`}
    >
      {!activeFile && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black text-xs text-on-surface-variant">
          <span className="font-title text-sm font-semibold text-on-surface">
            No file open
          </span>
          <span className="font-stitch-body text-xs text-outline">
            Create or select a file from the Explorer to start coding together.
          </span>
        </div>
      )}

      <Editor
        theme="devsync-dark"
        onMount={handleMount}
        options={editorOptions}
      />
    </div>
  );
}
