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

  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const providerRef = useRef<WebsocketProvider | null>(null);
  const [editorReady, setEditorReady] = useState(false);

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;

  const editorOptions = useMemo<Monaco.editor.IStandaloneEditorConstructionOptions>(
    () => ({
      readOnly: role === 'viewer',
      fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 13,
      lineHeight: 21,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      automaticLayout: true,
      padding: { top: 20 },
      smoothScrolling: true,
      renderLineHighlight: 'line',
      tabSize: 4,
    }),
    [role],
  );

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    monaco.editor.defineTheme('devsync-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6E7681', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'A5B4FC' },
        { token: 'string', foreground: '86EFAC' },
        { token: 'number', foreground: 'FCD34D' },
      ],
      colors: {
        'editor.background': '#0D0F12',
        'editor.lineHighlightBackground': '#141820',
        'editorLineNumber.foreground': '#484F58',
        'editorLineNumber.activeForeground': '#8B949E',
        'editorCursor.foreground': '#E6EDF3',
        'editor.selectionBackground': '#6366F138',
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

    setEditorReady(true);
  };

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

    const room = `file:${projectId}:${activeFile.id}`;
    const ydoc = new Y.Doc();
    const idbPersistence = new IndexeddbPersistence(`editor-${room}`, ydoc);
    const ytext = ydoc.getText('monaco');
    const ymeta = ydoc.getMap<boolean>('meta');

    const provider = new WebsocketProvider(getYjsWsUrl(), room, ydoc);
    providerRef.current = provider;

    setCollabStatus('connecting');
    setLocalTypingStatus('idle');
    provider.awareness.setLocalStateField('status', 'idle');

    const { localUser: userState, hasJoined: joined } = useWorkspaceStore.getState();
    if (joined) {
      provider.awareness.setLocalStateField('user', {
        name: userState.name,
        color: userState.color,
      });
    }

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

    const trySeedBoilerplate = () => {
      const currentUserId = useWorkspaceStore.getState().localUser.userId;
      const isCreator = !activeFile.ownerId || activeFile.ownerId === currentUserId;
      if (!isCreator) return;
      if (ymeta.get('initialized') || ytext.length > 0) return;

      ydoc.transact(() => {
        if (!ymeta.get('initialized') && ytext.length === 0) {
          ymeta.set('initialized', true);
          ytext.insert(0, meta.template);
        }
      }, 'template');
    };

    let idleTimer: number | undefined;
    let offlineSeedTimer: number | undefined;
    let wsSynced = false;

    const onIdbSynced = () => {
      if (wsSynced) return;
      offlineSeedTimer = window.setTimeout(() => {
        if (!wsSynced && !provider.wsconnected) {
          trySeedBoilerplate();
          runDiagnostics();
        }
      }, 1500);
    };
    idbPersistence.once('synced', onIdbSynced);

    const onSync = (isSynced: boolean) => {
      if (!isSynced) return;
      wsSynced = true;
      if (offlineSeedTimer !== undefined) window.clearTimeout(offlineSeedTimer);
      trySeedBoilerplate();
      runDiagnostics();
    };

    const onStatus = ({ status }: { status: 'connected' | 'disconnected' | 'connecting' }) => {
      setCollabStatus(status);
    };

    const onTextChange = (_event: Y.YTextEvent, tr: Y.Transaction) => {
      updateFileContent(activeFile.id, ytext.toString());
      if (!tr.local || tr.origin === 'template') return;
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
    );

    runDiagnostics();

    return () => {
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      if (offlineSeedTimer !== undefined) window.clearTimeout(offlineSeedTimer);
      if (diagTimer !== undefined) window.clearTimeout(diagTimer);
      setLocalTypingStatus('idle');
      setDiagnostics(0, null);
      setJumpToLineHandler(null);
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
    activeFile?.ownerId,
    editorReady,
    projectId,
    setCollabStatus,
    setDiagnostics,
    setJumpToLineHandler,
    setLocalTypingStatus,
    updateFileContent,
  ]);

  useEffect(() => {
    const provider = providerRef.current;
    if (!provider || !hasJoined) return;
    provider.awareness.setLocalStateField('user', {
      name: localUser.name,
      color: localUser.color,
    });
  }, [hasJoined, localUser.name, localUser.color]);

  return (
    <div
      className={`relative flex-1 min-h-0 bg-[#0D0F12] ${
        liveCursorsEnabled ? '' : 'hide-remote-cursors'
      }`}
    >
      {!activeFile && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0D0F12] text-xs text-[#7D8590]">
          <span>No file open</span>
          <span className="text-[11px] text-[#484F58]">
            Create a file from the Explorer to start coding.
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
