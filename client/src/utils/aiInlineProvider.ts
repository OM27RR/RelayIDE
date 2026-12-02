import type * as Monaco from 'monaco-editor';
import type { AiInlineCompleteResponse } from '@devsync/shared';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { apiFetch, getStoredAuthToken } from '@/utils/apiClient';
import { getFilePath, getLanguageMeta } from '@/utils/languageMeta';

let registeredMonaco: typeof Monaco | null = null;
const suggestionCache = new Map<string, string>();
const SUPPORTED_MONACO_LANGS = [
  'javascript',
  'typescript',
  'python',
  'c',
  'cpp',
  'java',
  'go',
  'rust',
];

/**
 * Register automated context-aware inline coding suggestions (ghost text)
 * powered by /api/ai/complete for all supported languages in Monaco.
 */
export function registerAiInlineCompletions(monaco: typeof Monaco): void {
  if (registeredMonaco === monaco) return;
  registeredMonaco = monaco;

  monaco.languages.registerInlineCompletionsProvider(SUPPORTED_MONACO_LANGS, {
    provideInlineCompletions: async (model, position, _context, token) => {
      const store = useWorkspaceStore.getState();
      if (
        !store.aiSuggestionsEnabled ||
        store.role === 'viewer' ||
        !getStoredAuthToken()
      ) {
        return { items: [] };
      }

      const activeFile = store.files.find((f) => f.id === store.activeFileId);
      if (!activeFile) return { items: [] };

      const fullOffset = model.getOffsetAt(position);
      const fullText = model.getValue();
      const prefix = fullText.slice(0, fullOffset);
      const suffix = fullText.slice(fullOffset);

      if (prefix.trim().length < 4) {
        return { items: [] };
      }

      const cacheKey = `${activeFile.id}:${prefix.slice(-240)}::${suffix.slice(0, 80)}`;
      const cached = suggestionCache.get(cacheKey);
      if (cached) {
        return {
          items: [
            {
              insertText: cached,
              range: new monaco.Range(
                position.lineNumber,
                position.column,
                position.lineNumber,
                position.column,
              ),
            },
          ],
        };
      }

      // Debounce rapid typing before calling the AI completion endpoint
      const waited = await new Promise<boolean>((resolve) => {
        const timer = window.setTimeout(() => resolve(true), 600);
        token.onCancellationRequested(() => {
          window.clearTimeout(timer);
          resolve(false);
        });
      });

      if (!waited || token.isCancellationRequested) {
        return { items: [] };
      }

      const latestState = useWorkspaceStore.getState();
      if (!latestState.aiSuggestionsEnabled || latestState.role === 'viewer') {
        return { items: [] };
      }

      const latestExec =
        latestState.executions.find((e) => e.id === latestState.activeExecutionId) ??
        latestState.executions[0] ??
        null;
      const lastError =
        latestExec && (latestExec.exitCode !== 0 || latestExec.stderr)
          ? latestExec.stderr
          : undefined;

      latestState.setAiSuggesting(true);
      try {
        const res = await apiFetch<AiInlineCompleteResponse>('/api/ai/complete', {
          method: 'POST',
          body: JSON.stringify({
            filePath: getFilePath(activeFile.id, latestState.files),
            language: getLanguageMeta(activeFile.name).displayName,
            prefix,
            suffix,
            lastError,
          }),
        });

        if (token.isCancellationRequested || !res.completion) {
          return { items: [] };
        }

        if (suggestionCache.size > 40) {
          const oldestKey = suggestionCache.keys().next().value;
          if (oldestKey) suggestionCache.delete(oldestKey);
        }
        suggestionCache.set(cacheKey, res.completion);

        return {
          items: [
            {
              insertText: res.completion,
              range: new monaco.Range(
                position.lineNumber,
                position.column,
                position.lineNumber,
                position.column,
              ),
            },
          ],
        };
      } catch {
        return { items: [] };
      } finally {
        useWorkspaceStore.getState().setAiSuggesting(false);
      }
    },
    freeInlineCompletions: () => {},
  });
}
