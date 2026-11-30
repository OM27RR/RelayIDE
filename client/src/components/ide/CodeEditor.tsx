import { useEffect, useRef } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type * as Monaco from 'monaco-editor';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta } from '@/utils/languageMeta';

export function CodeEditor() {
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const fileContents = useWorkspaceStore((s) => s.fileContents);
  const role = useWorkspaceStore((s) => s.role);
  const liveCursorsEnabled = useWorkspaceStore((s) => s.liveCursorsEnabled);
  const updateFileContent = useWorkspaceStore((s) => s.updateFileContent);
  const setCursorPosition = useWorkspaceStore((s) => s.setCursorPosition);

  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const decorationsRef = useRef<Monaco.editor.IEditorDecorationsCollection | null>(null);

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;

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
  };

  // Preview remote cursor badges on solver.py until Yjs WebSocket awareness (Step 3) replaces this.
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    decorationsRef.current?.clear();
    if (!liveCursorsEnabled || activeFile?.name !== 'solver.py') return;

    decorationsRef.current = editor.createDecorationsCollection([
      {
        range: new monaco.Range(5, 16, 5, 17),
        options: {
          className: 'remote-cursor-aarav',
          afterContentClassName: 'remote-cursor-label-aarav',
        },
      },
      {
        range: new monaco.Range(9, 15, 9, 16),
        options: {
          className: 'remote-cursor-maya',
          afterContentClassName: 'remote-cursor-label-maya',
        },
      },
    ]);
  }, [activeFile?.name, liveCursorsEnabled]);

  if (!activeFile) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 bg-[#0D0F12] text-xs text-[#7D8590]">
        <span>No file open</span>
        <span className="text-[11px] text-[#484F58]">
          Create a file from the Explorer to start coding.
        </span>
      </div>
    );
  }

  const meta = getLanguageMeta(activeFile.name);
  const value = fileContents[activeFile.id] ?? '';

  return (
    <div className="flex-1 min-h-0 bg-[#0D0F12]">
      <Editor
        path={activeFile.id}
        language={meta.monacoLanguage}
        value={value}
        theme="devsync-dark"
        onMount={handleMount}
        onChange={(nextValue) => updateFileContent(activeFile.id, nextValue ?? '')}
        options={{
          readOnly: role === 'viewer',
          fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
          fontSize: 13,
          lineHeight: 21,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          padding: { top: 12 },
          smoothScrolling: true,
          renderLineHighlight: 'line',
          tabSize: 4,
        }}
      />
    </div>
  );
}
