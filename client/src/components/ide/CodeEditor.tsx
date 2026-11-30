import { useEffect, useMemo, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { IndexeddbPersistence } from 'y-indexeddb';
import type { SupportedLanguage } from '@devsync/shared';
import { attachRemoteCursors } from '@/collab/remoteCursors';
import { bindYTextToMonaco } from '@/collab/yMonacoTextBinding';
import { getYjsWsUrl } from '@/collab/yjsClient';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta, getLanguageMetaById } from '@/utils/languageMeta';

const TYPING_IDLE_MS = 1500;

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
  const setActiveFileLanguage = useWorkspaceStore((s) => s.setActiveFileLanguage);
  const setFileLanguageSetter = useWorkspaceStore((s) => s.setFileLanguageSetter);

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
      setActiveFileLanguage(null);
      setFileLanguageSetter(null);
      return;
    }
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const defaultMeta = getLanguageMeta(activeFile.name);
    const modelUri = monaco.Uri.parse(`inmemory://devsync/${activeFile.id}`);
    const existingModel = monaco.editor.getModel(modelUri);
    if (existingModel) existingModel.dispose();

    const model = monaco.editor.createModel('', defaultMeta.monacoLanguage, modelUri);
    // Force LF (\n) on all OSes so Windows CRLF (\r\n) never desyncs Yjs offsets from macOS/Linux.
    model.setEOL(monaco.editor.EndOfLineSequence.LF);
    editor.setModel(model);

    const room = `file:${projectId}:${activeFile.id}`;
    const ydoc = new Y.Doc();
    const idbPersistence = new IndexeddbPersistence(`editor-${room}`, ydoc);
    const ytext = ydoc.getText('monaco');
    const ymeta = ydoc.getMap<SupportedLanguage>('meta');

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

    const applySharedLanguage = () => {
      const sharedLang = ymeta.get('language') ?? defaultMeta.supportedLanguage;
      const meta = getLanguageMetaById(sharedLang);
      if (!model.isDisposed()) {
        monaco.editor.setModelLanguage(model, meta.monacoLanguage);
      }
      setActiveFileLanguage(meta.supportedLanguage);
    };

    ymeta.observe(applySharedLanguage);
    applySharedLanguage();

    setFileLanguageSetter((nextLanguage) => {
      const nextMeta = getLanguageMetaById(nextLanguage);
      ydoc.transact(() => {
        ymeta.set('language', nextMeta.supportedLanguage);
        if (ytext.toString().trim().length === 0) {
          if (ytext.length > 0) ytext.delete(0, ytext.length);
          ytext.insert(0, nextMeta.template);
        }
      }, 'template');
    });

    let idleTimer: number | undefined;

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

    return () => {
      if (idleTimer !== undefined) window.clearTimeout(idleTimer);
      setLocalTypingStatus('idle');
      setFileLanguageSetter(null);
      detachCursors();
      ymeta.unobserve(applySharedLanguage);
      ytext.unobserve(onTextChange);
      provider.off('status', onStatus);
      if (!model.isDisposed()) {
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
    editorReady,
    projectId,
    setActiveFileLanguage,
    setCollabStatus,
    setFileLanguageSetter,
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

  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor?.getModel();
    if (!monaco || !model || !activeFile) return;
    const sharedLang = useWorkspaceStore.getState().activeFileLanguage;
    if (!sharedLang) {
      const meta = getLanguageMeta(activeFile.name);
      monaco.editor.setModelLanguage(model, meta.monacoLanguage);
    }
  }, [activeFile?.name]);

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
