import type { SupportedLanguage } from '@devsync/shared';

export interface LanguageMeta {
  monacoLanguage: string;
  supportedLanguage: SupportedLanguage;
  displayName: string;
  runtimeLabel: string;
  badgeText: string;
  badgeColorClass: string;
}

const LANGUAGE_MAP: Record<SupportedLanguage, LanguageMeta> = {
  python: {
    monacoLanguage: 'python',
    supportedLanguage: 'python',
    displayName: 'Python',
    runtimeLabel: 'Python 3.12.4',
    badgeText: 'PY',
    badgeColorClass: 'text-sky-400',
  },
  cpp: {
    monacoLanguage: 'cpp',
    supportedLanguage: 'cpp',
    displayName: 'C++',
    runtimeLabel: 'g++ 13.2 (C++20)',
    badgeText: 'C++',
    badgeColorClass: 'text-indigo-400',
  },
  javascript: {
    monacoLanguage: 'javascript',
    supportedLanguage: 'javascript',
    displayName: 'JavaScript',
    runtimeLabel: 'Node.js v22',
    badgeText: 'JS',
    badgeColorClass: 'text-amber-400',
  },
  typescript: {
    monacoLanguage: 'typescript',
    supportedLanguage: 'typescript',
    displayName: 'TypeScript',
    runtimeLabel: 'tsx / TS 5.7',
    badgeText: 'TS',
    badgeColorClass: 'text-blue-400',
  },
  java: {
    monacoLanguage: 'java',
    supportedLanguage: 'java',
    displayName: 'Java',
    runtimeLabel: 'OpenJDK 21',
    badgeText: 'JAVA',
    badgeColorClass: 'text-orange-400',
  },
};

const EXT_TO_LANG: Record<string, SupportedLanguage> = {
  py: 'python',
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
};

/** Resolve editor, badge, and runtime metadata from a filename. */
export function getLanguageMeta(filename: string): LanguageMeta {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const lang = EXT_TO_LANG[ext] ?? 'javascript';
  return LANGUAGE_MAP[lang];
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
