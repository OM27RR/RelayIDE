import { useEffect, useMemo, useRef, useState } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { attachRemoteCursors } from '@/collab/remoteCursors';
import { bindYTextToMonaco } from '@/collab/yMonacoTextBinding';
import { getYjsWsUrl } from '@/collab/yjsClient';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta } from '@/utils/languageMeta';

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

    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition({
        lineNumber: e.position.lineNumber,
        column: e.position.column,
      });
    });

    setEditorReady(true);
  };

  useEffect(() => {
    if (!editorReady || !activeFile) return;
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const meta = getLanguageMeta(activeFile.name);
    const modelUri = monaco.Uri.parse(`inmemory://devsync/${activeFile.id}`);
    const existingModel = monaco.editor.getModel(modelUri);
    if (existingModel) existingModel.dispose();

    const model = monaco.editor.createModel('', meta.monacoLanguage, modelUri);
    editor.setModel(model);
    if (!useWorkspaceStore.getState().identityPromptOpen) {
      editor.focus();
    }

    const ydoc = new Y.Doc();
    const ytext = ydoc.getText('monaco');
    const provider = new WebsocketProvider(
      getYjsWsUrl(),
      `file:${projectId}:${activeFile.id}`,
      ydoc,
    );
    providerRef.current = provider;

    setCollabStatus('connecting');

    const { localUser: userState, hasJoined: joined } = useWorkspaceStore.getState();
    if (joined) {
      provider.awareness.setLocalStateField('user', {
        name: userState.name,
        color: userState.color,
      });
    }

    const onStatus = ({ status }: { status: 'connected' | 'disconnected' | 'connecting' }) => {
      setCollabStatus(status);
    };
    const onTextChange = () => {
      updateFileContent(activeFile.id, ytext.toString());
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
      detachCursors();
      ytext.unobserve(onTextChange);
      provider.off('status', onStatus);
      if (!model.isDisposed()) {
        binding.destroy();
      }
      provider.destroy();
      ydoc.destroy();
      providerRef.current = null;
      if (editor.getModel() === model) {
        editor.setModel(null);
      }
      if (!model.isDisposed()) {
        model.dispose();
      }
    };
  }, [activeFile?.id, editorReady, projectId, setCollabStatus, updateFileContent]);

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
    const meta = getLanguageMeta(activeFile.name);
    monaco.editor.setModelLanguage(model, meta.monacoLanguage);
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
