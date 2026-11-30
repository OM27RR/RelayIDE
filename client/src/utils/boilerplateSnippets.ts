import type * as Monaco from 'monaco-editor';
import { SUPPORTED_LANGUAGES } from '@/utils/languageMeta';

let registered = false;

const SNIPPET_BODIES: Record<string, string> = {
  javascript: 'function main() {\n    $0\n}\n\nmain();\n',
  typescript: 'function main(): void {\n    $0\n}\n\nmain();\n',
  python: 'def main():\n    $0\n\nif __name__ == "__main__":\n    main()\n',
  c: '#include <stdio.h>\n\nint main() {\n    $0\n    return 0;\n}\n',
  cpp: '#include<bits/stdc++.h>\nusing namespace std;\n\nint main(){\n    $0\n    return 0;\n}\n',
  java: 'public class Main {\n    public static void main(String[] args) {\n        $0\n    }\n}\n',
  go: 'package main\n\nfunc main() {\n    $0\n}\n',
  rust: 'fn main() {\n    $0\n}\n',
};

/**
 * Register a VS Code-style "boilerplate" snippet completion across all supported languages
 * so files start empty and boilerplate expands cleanly with the cursor indented inside main.
 */
export function registerBoilerplateProviders(monaco: typeof Monaco): void {
  if (registered) return;
  registered = true;

  for (const lang of SUPPORTED_LANGUAGES) {
    const snippetBody = SNIPPET_BODIES[lang.supportedLanguage] ?? lang.template;

    monaco.languages.registerCompletionItemProvider(lang.monacoLanguage, {
      provideCompletionItems: (model, position) => {
        const word = model.getWordUntilPosition(position);
        const range: Monaco.IRange = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };

        return {
          suggestions: [
            {
              label: 'boilerplate',
              kind: monaco.languages.CompletionItemKind.Snippet,
              detail: `${lang.displayName} boilerplate`,
              documentation: lang.template.trim(),
              insertText: snippetBody,
              insertTextRules:
                monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              sortText: '0000',
              range,
            },
          ],
        };
      },
    });
  }
}
