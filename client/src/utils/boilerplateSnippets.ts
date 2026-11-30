import type * as Monaco from 'monaco-editor';
import { SUPPORTED_LANGUAGES } from '@/utils/languageMeta';

let registered = false;

const SNIPPET_BODIES: Record<string, string> = {
  javascript: 'console.log("${1:Hello, DevSync!}");\n$0',
  typescript: 'const msg: string = "${1:Hello, DevSync!}";\nconsole.log(msg);\n$0',
  python: 'print("${1:Hello, DevSync!}")\n$0',
  c: '#include <stdio.h>\n\nint main() {\n    printf("${1:Hello, DevSync!}\\n");\n    $0return 0;\n}\n',
  cpp: '#include <iostream>\n\nint main() {\n    std::cout << "${1:Hello, DevSync!}" << std::endl;\n    $0return 0;\n}\n',
  java: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("${1:Hello, DevSync!}");\n        $0\n    }\n}\n',
  go: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("${1:Hello, DevSync!}")\n    $0\n}\n',
  rust: 'fn main() {\n    println!("${1:Hello, DevSync!}");\n    $0\n}\n',
};

/**
 * Register a VS Code-style "boilerplate" snippet completion across all supported languages
 * so files start empty and boilerplate only expands when the user types "boilerplate".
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
              detail: `${lang.displayName} starter boilerplate`,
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
