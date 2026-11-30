import type * as Monaco from 'monaco-editor';
import type { SupportedLanguage } from '@devsync/shared';

interface CrossLangRule {
  pattern: RegExp;
  message: string;
  excludedLanguages: SupportedLanguage[];
}

const CROSS_LANG_RULES: CrossLangRule[] = [
  {
    pattern: /\bSystem\.out\.(println|print|printf)\b/,
    message: 'Java syntax (System.out) is not valid in this language.',
    excludedLanguages: ['java'],
  },
  {
    pattern: /\bpublic\s+static\s+void\s+main\b/,
    message: 'Java entry-point syntax (public static void main) is only valid in .java files.',
    excludedLanguages: ['java'],
  },
  {
    pattern: /^\s*import\s+java\./,
    message: 'Java package import is only valid in .java files.',
    excludedLanguages: ['java'],
  },
  {
    pattern: /^\s*#\s*include\s*[<"]/,
    message: 'C/C++ preprocessor directive (#include) is only valid in .c / .cpp files.',
    excludedLanguages: ['c', 'cpp'],
  },
  {
    pattern: /\bstd::(cout|cin|endl|vector|string)\b/,
    message: 'C++ standard library syntax (std::) is only valid in .cpp files.',
    excludedLanguages: ['cpp'],
  },
  {
    pattern: /\bconsole\.(log|error|warn|info)\s*\(/,
    message: 'JavaScript/TypeScript console API is only valid in .js / .ts files.',
    excludedLanguages: ['javascript', 'typescript'],
  },
  {
    pattern: /\bfmt\.(Println|Printf|Print|Sprintf)\s*\(/,
    message: 'Go fmt package call is only valid in .go files.',
    excludedLanguages: ['go'],
  },
  {
    pattern: /^\s*package\s+main\b/,
    message: 'Go package declaration is only valid in .go files.',
    excludedLanguages: ['go'],
  },
  {
    pattern: /\bfunc\s+[A-Za-z_]\w*\s*\(/,
    message: 'Go function syntax (func) is only valid in .go files.',
    excludedLanguages: ['go'],
  },
  {
    pattern: /\bfn\s+[A-Za-z_]\w*\s*\(/,
    message: 'Rust function syntax (fn) is only valid in .rs files.',
    excludedLanguages: ['rust'],
  },
  {
    pattern: /\bprintln!\s*\(/,
    message: 'Rust macro syntax (println!) is only valid in .rs files.',
    excludedLanguages: ['rust'],
  },
  {
    pattern: /^\s*def\s+[A-Za-z_]\w*\s*\([^)]*\)\s*:/,
    message: 'Python function syntax (def ...:) is only valid in .py files.',
    excludedLanguages: ['python'],
  },
  {
    pattern: /^\s*elif\b/,
    message: 'Python keyword (elif) is only valid in .py files; use "else if".',
    excludedLanguages: ['python'],
  },
  {
    pattern: /\bprintf\s*\(/,
    message: 'C printf() syntax is not valid in this language.',
    excludedLanguages: ['c', 'cpp', 'java'],
  },
];

const SEMICOLON_LANGUAGES = new Set<SupportedLanguage>(['c', 'cpp', 'java', 'rust']);

function makeMarker(
  monaco: typeof Monaco,
  lineNumber: number,
  startColumn: number,
  endColumn: number,
  message: string,
): Monaco.editor.IMarkerData {
  return {
    severity: monaco.MarkerSeverity.Error,
    message,
    startLineNumber: lineNumber,
    startColumn: Math.max(1, startColumn),
    endLineNumber: lineNumber,
    endColumn: Math.max(startColumn + 1, endColumn),
  };
}

function stripLineComment(line: string, lang: SupportedLanguage): string {
  const commentToken = lang === 'python' ? '#' : '//';
  let inSingle = false;
  let inDouble = false;
  let escaped = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble) {
      if (commentToken === '#' && ch === '#') {
        return line.slice(0, i);
      }
      if (commentToken === '//' && ch === '/' && line[i + 1] === '/') {
        return line.slice(0, i);
      }
    }
  }
  return line;
}

function isSemicolonExempt(trimmed: string, lang: SupportedLanguage): boolean {
  if (!trimmed) return true;
  if (trimmed.startsWith('#') || trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
    return true;
  }
  if (trimmed.startsWith('@')) return true; // Java annotations
  if (trimmed.endsWith(';') || trimmed.endsWith('{') || trimmed.endsWith('}') || trimmed.endsWith(',') || trimmed.endsWith('(') || trimmed.endsWith('[')) {
    return true;
  }
  if (trimmed.endsWith(':') || trimmed.endsWith('+') || trimmed.endsWith('-') || trimmed.endsWith('*') || trimmed.endsWith('/') || trimmed.endsWith('.') || trimmed.endsWith('&&') || trimmed.endsWith('||') || trimmed.endsWith('->') || trimmed.endsWith('=>')) {
    return true;
  }
  if (/^(if|else|for|while|switch|try|catch|finally|struct|class|enum|namespace|public|private|protected)\b/.test(trimmed) && !trimmed.includes('=')) {
    return true;
  }
  if (lang === 'java' && /^(public|private|protected|static|abstract|final|synchronized)\b/.test(trimmed) && trimmed.endsWith(')')) {
    return true;
  }
  if (lang === 'rust' && /^(fn|pub\s+fn|impl|trait|match|loop|if|else|for|while|mod)\b/.test(trimmed)) {
    return true;
  }
  if ((lang === 'c' || lang === 'cpp') && trimmed.endsWith(')')) {
    // Allow function signatures split before '{' on next line
    return /^(void|int|long|double|float|char|bool|auto|static|inline|const|virtual)\b/.test(trimmed);
  }
  return false;
}

/** Validate syntax and cross-language mismatches for the given Monaco model. */
export function validateModelSyntax(
  model: Monaco.editor.ITextModel,
  lang: SupportedLanguage,
  monaco: typeof Monaco,
): Monaco.editor.IMarkerData[] {
  const markers: Monaco.editor.IMarkerData[] = [];
  const lineCount = model.getLineCount();

  const bracketStack: Array<{ char: string; line: number; col: number }> = [];
  const matchingClose: Record<string, string> = { '(': ')', '{': '}', '[': ']' };
  const expectedOpen: Record<string, string> = { ')': '(', '}': '{', ']': '[' };
  let inBlockComment = false;

  for (let lineNum = 1; lineNum <= lineCount; lineNum += 1) {
    const rawLine = model.getLineContent(lineNum);
    const codePart = stripLineComment(rawLine, lang);
    const trimmed = codePart.trim();

    if (!trimmed) continue;

    // Track /* ... */ block comments for C-family / Go / Rust / JS / TS
    if (lang !== 'python') {
      if (inBlockComment) {
        if (trimmed.includes('*/')) inBlockComment = false;
        continue;
      }
      if (trimmed.startsWith('/*')) {
        if (!trimmed.includes('*/')) inBlockComment = true;
        continue;
      }
    }

    // 1. Cross-language syntax mismatch rules
    for (const rule of CROSS_LANG_RULES) {
      if (rule.excludedLanguages.includes(lang)) continue;
      const match = rule.pattern.exec(codePart);
      if (match) {
        const startCol = match.index + 1;
        const endCol = startCol + match[0].length;
        markers.push(makeMarker(monaco, lineNum, startCol, endCol, rule.message));
      }
    }

    // 2. Language-specific syntax rules
    if (lang === 'python') {
      if (/^(def|class|if|elif|else|for|while|try|except|finally|with)\b/.test(trimmed)) {
        if (trimmed.endsWith('{')) {
          const braceCol = rawLine.lastIndexOf('{') + 1;
          markers.push(
            makeMarker(
              monaco,
              lineNum,
              braceCol,
              braceCol + 1,
              'Python uses ":" and indentation instead of "{" for blocks.',
            ),
          );
        } else if (!trimmed.endsWith(':') && !trimmed.endsWith('\\')) {
          markers.push(
            makeMarker(
              monaco,
              lineNum,
              rawLine.length,
              rawLine.length + 1,
              'Expected ":" at end of Python block header.',
            ),
          );
        }
      }
      if (trimmed.endsWith(';') && !trimmed.startsWith('"') && !trimmed.startsWith("'")) {
        const semiCol = rawLine.lastIndexOf(';') + 1;
        markers.push(
          makeMarker(
            monaco,
            lineNum,
            semiCol,
            semiCol + 1,
            'Unnecessary trailing ";" in Python.',
          ),
        );
      }
      if (/^(const|let|var|int|float|double|String|boolean)\s+[A-Za-z_]\w*\s*=/.test(trimmed)) {
        const kw = trimmed.split(/\s+/)[0];
        const col = rawLine.indexOf(kw) + 1;
        markers.push(
          makeMarker(
            monaco,
            lineNum,
            col,
            col + kw.length,
            `Python variables do not use "${kw}" type/declaration keywords.`,
          ),
        );
      }
      if (/\bprint\s+["'(]/.test(trimmed) === false && /\bprint\s+[A-Za-z0-9_"']/.test(trimmed)) {
        const col = rawLine.indexOf('print') + 1;
        markers.push(
          makeMarker(
            monaco,
            lineNum,
            col,
            col + 5,
            'Python 3 requires parentheses: print(...).',
          ),
        );
      }
    } else {
      // C / C++ / Java / JS / TS / Go / Rust checks
      if (lang === 'java' && /\b(const|let|var)\s+[A-Za-z_]\w*\s*=/.test(trimmed)) {
        const match = /\b(const|let)\s+/.exec(codePart);
        if (match) {
          markers.push(
            makeMarker(
              monaco,
              lineNum,
              match.index + 1,
              match.index + 1 + match[1].length,
              `Java uses explicit types (e.g. int, String) instead of "${match[1]}".`,
            ),
          );
        }
      }

      if ((lang === 'c' || lang === 'cpp') && /\b(let|const\s+\w+\s*=|public\s+class|interface\s+\w+)\b/.test(trimmed)) {
        const match = /\b(let|public\s+class|interface)\b/.exec(codePart);
        if (match) {
          markers.push(
            makeMarker(
              monaco,
              lineNum,
              match.index + 1,
              match.index + 1 + match[0].length,
              `"${match[0]}" is not valid ${lang === 'c' ? 'C' : 'C++'} syntax.`,
            ),
          );
        }
      }

      if (SEMICOLON_LANGUAGES.has(lang) && !isSemicolonExempt(trimmed, lang)) {
        markers.push(
          makeMarker(
            monaco,
            lineNum,
            rawLine.length,
            rawLine.length + 1,
            `Expected ";" at end of statement in ${lang.toUpperCase()}.`,
          ),
        );
      }
    }

    // 3. String literal & bracket balance checks (JS/TS uses Monaco's built-in TS worker for brackets/templates)
    if (lang === 'javascript' || lang === 'typescript') {
      continue;
    }
    let inSingle = false;
    let inDouble = false;
    let escaped = false;
    for (let i = 0; i < codePart.length; i += 1) {
      const ch = codePart[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"' && !inSingle) {
        inDouble = !inDouble;
        continue;
      }
      if (ch === "'" && !inDouble) {
        // Ignore Rust lifetime tokens like 'a
        if (lang === 'rust' && /[a-zA-Z_]/.test(codePart[i + 1] ?? '') && codePart[i + 2] !== "'") {
          continue;
        }
        inSingle = !inSingle;
        continue;
      }
      if (inSingle || inDouble) continue;

      if (ch in matchingClose) {
        bracketStack.push({ char: ch, line: lineNum, col: i + 1 });
      } else if (ch in expectedOpen) {
        const top = bracketStack[bracketStack.length - 1];
        if (!top || top.char !== expectedOpen[ch]) {
          markers.push(
            makeMarker(
              monaco,
              lineNum,
              i + 1,
              i + 2,
              `Unexpected "${ch}" — no matching "${expectedOpen[ch]}".`,
            ),
          );
        } else {
          bracketStack.pop();
        }
      }
    }

    if (inDouble) {
      const quoteCol = rawLine.lastIndexOf('"') + 1;
      markers.push(
        makeMarker(
          monaco,
          lineNum,
          quoteCol,
          rawLine.length + 1,
          'Unterminated double-quoted string literal.',
        ),
      );
    }
    if (inSingle && lang !== 'rust') {
      const quoteCol = rawLine.lastIndexOf("'") + 1;
      markers.push(
        makeMarker(
          monaco,
          lineNum,
          quoteCol,
          rawLine.length + 1,
          'Unterminated single-quoted string/char literal.',
        ),
      );
    }
  }

  for (const unclosed of bracketStack) {
    markers.push(
      makeMarker(
        monaco,
        unclosed.line,
        unclosed.col,
        unclosed.col + 1,
        `Unclosed "${unclosed.char}" — missing "${matchingClose[unclosed.char]}".`,
      ),
    );
  }

  return markers;
}
