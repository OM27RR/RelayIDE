import type { SupportedLanguage } from '@devsync/shared';

export interface LanguageMeta {
  monacoLanguage: string;
  supportedLanguage: SupportedLanguage;
  displayName: string;
  runtimeLabel: string;
  badgeText: string;
  badgeColorClass: string;
  template: string;
}

export const SUPPORTED_LANGUAGES: LanguageMeta[] = [
  {
    monacoLanguage: 'javascript',
    supportedLanguage: 'javascript',
    displayName: 'JavaScript',
    runtimeLabel: 'Node.js v22',
    badgeText: 'JS',
    badgeColorClass: 'text-amber-400',
    template: `console.log("Hello, DevSync!")\n`,
  },
  {
    monacoLanguage: 'typescript',
    supportedLanguage: 'typescript',
    displayName: 'TypeScript',
    runtimeLabel: 'tsx / TS 5.7',
    badgeText: 'TS',
    badgeColorClass: 'text-blue-400',
    template: `const msg: string = "Hello, DevSync!"\nconsole.log(msg)\n`,
  },
  {
    monacoLanguage: 'python',
    supportedLanguage: 'python',
    displayName: 'Python',
    runtimeLabel: 'Python 3.12.4',
    badgeText: 'PY',
    badgeColorClass: 'text-sky-400',
    template: `print("Hello, DevSync!")\n`,
  },
  {
    monacoLanguage: 'c',
    supportedLanguage: 'c',
    displayName: 'C',
    runtimeLabel: 'gcc 13.2 (C17)',
    badgeText: 'C',
    badgeColorClass: 'text-cyan-400',
    template: `#include <stdio.h>\n\nint main() {\n    printf("Hello, DevSync!\\n");\n    return 0;\n}\n`,
  },
  {
    monacoLanguage: 'cpp',
    supportedLanguage: 'cpp',
    displayName: 'C++',
    runtimeLabel: 'g++ 13.2 (C++20)',
    badgeText: 'C++',
    badgeColorClass: 'text-indigo-400',
    template: `#include <iostream>\n\nint main() {\n    std::cout << "Hello, DevSync!" << std::endl;\n    return 0;\n}\n`,
  },
  {
    monacoLanguage: 'java',
    supportedLanguage: 'java',
    displayName: 'Java',
    runtimeLabel: 'OpenJDK 21',
    badgeText: 'JAVA',
    badgeColorClass: 'text-orange-400',
    template: `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, DevSync!");\n    }\n}\n`,
  },
  {
    monacoLanguage: 'go',
    supportedLanguage: 'go',
    displayName: 'Go',
    runtimeLabel: 'Go 1.23',
    badgeText: 'GO',
    badgeColorClass: 'text-teal-400',
    template: `package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello, DevSync!")\n}\n`,
  },
  {
    monacoLanguage: 'rust',
    supportedLanguage: 'rust',
    displayName: 'Rust',
    runtimeLabel: 'rustc 1.82',
    badgeText: 'RS',
    badgeColorClass: 'text-rose-400',
    template: `fn main() {\n    println!("Hello, DevSync!");\n}\n`,
  },
];

const LANGUAGE_MAP: Record<SupportedLanguage, LanguageMeta> = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((meta) => [meta.supportedLanguage, meta]),
) as Record<SupportedLanguage, LanguageMeta>;

const EXT_TO_LANG: Record<string, SupportedLanguage> = {
  py: 'python',
  c: 'c',
  cpp: 'cpp',
  cc: 'cpp',
  cxx: 'cpp',
  h: 'cpp',
  hpp: 'cpp',
  js: 'javascript',
  mjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  java: 'java',
  go: 'go',
  rs: 'rust',
};

/** Resolve editor, badge, and runtime metadata from a filename. */
export function getLanguageMeta(filename: string): LanguageMeta {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const lang = EXT_TO_LANG[ext] ?? 'javascript';
  return LANGUAGE_MAP[lang];
}

/** Resolve metadata by SupportedLanguage id. */
export function getLanguageMetaById(id: string | undefined): LanguageMeta {
  if (id && id in LANGUAGE_MAP) {
    return LANGUAGE_MAP[id as SupportedLanguage];
  }
  return LANGUAGE_MAP.javascript;
}

/** Build the slash-delimited display path for a FileNode inside a flat tree. */
export function getFilePath(
  fileId: string,
  nodes: Array<{ id: string; name: string; parentId: string | null }>,
): string {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const parts: string[] = [];
  let current = byId.get(fileId);
  while (current) {
    parts.unshift(current.name);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return parts.join('/');
}
