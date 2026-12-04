import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  CornerDownLeft,
  FileCode,
  Loader2,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { AiActionMode } from '@devsync/shared';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { getLanguageMeta } from '@/utils/languageMeta';

interface ContentSegment {
  type: 'text' | 'code';
  content: string;
  language?: string;
}

function parseMarkdownSegments(raw: string): ContentSegment[] {
  const segments: ContentSegment[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIdx) {
      const textPart = raw.slice(lastIdx, match.index).trim();
      if (textPart) segments.push({ type: 'text', content: textPart });
    }
    segments.push({
      type: 'code',
      language: match[1] || undefined,
      content: match[2].replace(/\r?\n$/, ''),
    });
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < raw.length) {
    const tail = raw.slice(lastIdx).trim();
    if (tail) segments.push({ type: 'text', content: tail });
  }

  return segments.length > 0 ? segments : [{ type: 'text', content: raw }];
}

const QUICK_ACTIONS: Array<{ mode: AiActionMode; label: string }> = [
  { mode: 'explain', label: 'Explain' },
  { mode: 'fix', label: 'Fix Error' },
  { mode: 'refactor', label: 'Refactor' },
  { mode: 'tests', label: 'Tests' },
];

export function AiAssistantPane() {
  const files = useWorkspaceStore((s) => s.files);
  const activeFileId = useWorkspaceStore((s) => s.activeFileId);
  const role = useWorkspaceStore((s) => s.role);
  const selectedCode = useWorkspaceStore((s) => s.selectedCode);
  const executions = useWorkspaceStore((s) => s.executions);
  const activeExecutionId = useWorkspaceStore((s) => s.activeExecutionId);
  const aiMessages = useWorkspaceStore((s) => s.aiMessages);
  const aiLoading = useWorkspaceStore((s) => s.aiLoading);
  const aiError = useWorkspaceStore((s) => s.aiError);
  const aiModel = useWorkspaceStore((s) => s.aiModel);
  const sendAiPrompt = useWorkspaceStore((s) => s.sendAiPrompt);
  const clearAiMessages = useWorkspaceStore((s) => s.clearAiMessages);
  const applyAiCodeToEditor = useWorkspaceStore((s) => s.applyAiCodeToEditor);

  const [prompt, setPrompt] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;
  const activeMeta = activeFile ? getLanguageMeta(activeFile.name) : null;
  const latestExec =
    executions.find((e) => e.id === activeExecutionId) ?? executions[0] ?? null;
  const hasLatestError = Boolean(
    latestExec && (latestExec.exitCode !== 0 || latestExec.stderr),
  );

  const selectionLineCount = useMemo(() => {
    const trimmed = selectedCode.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\r?\n/).length;
  }, [selectedCode]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [aiMessages, aiLoading, aiError]);

  const handleSend = () => {
    const clean = prompt.trim();
    if (!clean || aiLoading) return;
    setPrompt('');
    void sendAiPrompt(clean, 'chat');
  };

  const handleQuickAction = (mode: AiActionMode) => {
    if (aiLoading) return;
    void sendAiPrompt('', mode);
  };

  const handleCopy = async (key: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(key);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleApply = (key: string, code: string) => {
    if (!activeFile || role === 'viewer') return;
    applyAiCodeToEditor(code);
    setAppliedId(key);
    window.setTimeout(() => {
      setAppliedId((prev) => (prev === key ? null : prev));
    }, 1500);
  };

  return (
    <div className="flex flex-col h-full select-text">
      <div className="h-10 px-3 flex items-center justify-between border-b border-outline-variant bg-surface-container-lowest shrink-0 select-none">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
          <span className="font-stitch-label text-[11px] font-semibold tracking-wider text-on-surface-variant uppercase truncate">
            AI Assistant
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="px-1.5 py-0.5 rounded bg-surface-container-low border border-outline-variant text-[10px] font-stitch-mono text-on-surface-variant">
            {aiModel}
          </span>
          <button
            type="button"
            onClick={clearAiMessages}
            title="Clear chat"
            className="p-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Active context summary */}
      <div className="px-2.5 py-2 border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center gap-1.5 shrink-0 select-none">
        {activeFile ? (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#28292C] border border-[#3C4043] text-[10px] text-[#E8EAED] max-w-full truncate">
            <FileCode className="w-3 h-3 text-[#9AA0A6] shrink-0" />
            <span className="truncate">{activeFile.name}</span>
            {activeMeta && (
              <span className="text-[#9AA0A6]">({activeMeta.displayName})</span>
            )}
          </span>
        ) : (
          <span className="text-[10px] text-[#9AA0A6]">
            Open a file to attach editor context
          </span>
        )}

        {selectionLineCount > 0 && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#2D2E31] border border-[#5F6368] text-[10px] text-[#F1F3F4]">
            <Code2 className="w-3 h-3 shrink-0" />
            <span>{selectionLineCount}L selected</span>
          </span>
        )}

        {hasLatestError && (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#5C1B18]/70 border border-[#F28B82]/40 text-[10px] text-[#FAD2CF]">
            <AlertCircle className="w-3 h-3 shrink-0" />
            <span>Error attached</span>
          </span>
        )}
      </div>

      {/* Quick actions */}
      <div className="px-2.5 py-2 border-b border-[#3C4043] grid grid-cols-2 gap-1.5 shrink-0 select-none">
        {QUICK_ACTIONS.map((action) => (
          <button
            key={action.mode}
            type="button"
            disabled={aiLoading}
            onClick={() => handleQuickAction(action.mode)}
            className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-[#28292C] border border-[#3C4043] hover:bg-[#2D2E31] hover:border-[#5F6368] disabled:opacity-50 text-[11px] font-medium text-[#E8EAED] transition-colors cursor-pointer"
          >
            <Wand2 className="w-3 h-3 text-[#BDC1C6] shrink-0" />
            <span>{action.label}</span>
          </button>
        ))}
      </div>

      {/* Chat messages */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 space-y-2.5"
      >
        {aiMessages.map((msg) => {
          const isUser = msg.role === 'user';
          const segments = parseMarkdownSegments(msg.content);

          return (
            <div
              key={msg.id}
              className={`rounded-md p-2.5 border text-xs leading-relaxed ${
                isUser
                  ? 'bg-[#2D2E31] border-[#3C4043] text-[#F1F3F4] ml-3'
                  : 'bg-[#202124] border-[#3C4043] text-[#E8EAED]'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6] mb-1 select-none">
                {isUser ? 'You' : 'DevSync AI'}
              </div>

              <div className="space-y-2 break-words">
                {segments.map((seg, idx) => {
                  const blockKey = `${msg.id}-${idx}`;
                  if (seg.type === 'text') {
                    return (
                      <div key={blockKey} className="whitespace-pre-wrap text-[12px]">
                        {seg.content}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={blockKey}
                      className="rounded border border-[#3C4043] bg-[#17181B] overflow-hidden"
                    >
                      <div className="px-2 py-1 border-b border-[#3C4043] bg-[#1F2023] flex items-center justify-between gap-2 select-none">
                        <span className="text-[10px] font-mono text-[#9AA0A6]">
                          {seg.language || 'code'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleCopy(blockKey, seg.content)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#28292C] hover:bg-[#35363A] border border-[#3C4043] text-[10px] text-[#E8EAED] cursor-pointer"
                          >
                            {copiedId === blockKey ? (
                              <>
                                <Check className="w-2.5 h-2.5 text-[#81C995]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-2.5 h-2.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          {activeFile && role !== 'viewer' && (
                            <button
                              type="button"
                              onClick={() => handleApply(blockKey, seg.content)}
                              title={
                                selectionLineCount > 0
                                  ? 'Replace selected code in editor'
                                  : `Replace ${activeFile.name} in editor`
                              }
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F1F3F4] hover:bg-white text-[10px] font-semibold text-[#202124] cursor-pointer"
                            >
                              {appliedId === blockKey ? (
                                <>
                                  <Check className="w-2.5 h-2.5" />
                                  <span>Applied</span>
                                </>
                              ) : (
                                <span>
                                  {selectionLineCount > 0 ? 'Replace Sel' : 'Apply'}
                                </span>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                      <pre className="p-2 overflow-x-auto text-[11px] font-mono leading-relaxed text-[#E8EAED]">
                        <code>{seg.content}</code>
                      </pre>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {aiLoading && (
          <div className="rounded-md p-2.5 border border-[#3C4043] bg-[#202124] flex items-center gap-2 text-xs text-[#BDC1C6]">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F1F3F4] shrink-0" />
            <span>Thinking...</span>
          </div>
        )}

        {aiError && (
          <div className="rounded-md p-2.5 border border-[#F28B82]/40 bg-[#5C1B18]/60 flex items-start gap-2 text-[11px] text-[#FAD2CF]">
            <AlertCircle className="w-3.5 h-3.5 text-[#F28B82] shrink-0 mt-0.5" />
            <span className="break-words">{aiError}</span>
          </div>
        )}
      </div>

      {/* Prompt input */}
      <div className="p-2.5 border-t border-outline-variant bg-surface-container-low shrink-0 select-none">
        <div className="flex flex-col gap-1.5">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={
              activeFile
                ? `Ask about ${activeFile.name}...`
                : 'Ask a coding question...'
            }
            className="w-full resize-none px-2.5 py-1.5 rounded bg-surface-container-lowest border border-outline-variant focus:border-primary text-xs text-on-surface placeholder:text-outline outline-none"
          />
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-outline">
              Enter to send · Shift+Enter newline
            </span>
            <button
              type="button"
              disabled={aiLoading || !prompt.trim()}
              onClick={handleSend}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-primary hover:opacity-90 disabled:opacity-50 text-[11px] font-semibold text-on-primary transition-opacity cursor-pointer"
            >
              <span>Send</span>
              <CornerDownLeft className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
