import { createHighlighter, type Highlighter } from 'shiki';

const PRELOADED_LANGS = [
  'python',
  'javascript',
  'typescript',
  'html',
  'css',
  'jsx',
  'tsx',
  'java',
  'c',
  'cpp',
  'json',
  'bash',
  'sql',
  'rust',
  'go',
  'markdown',
] as const;

const LANG_ALIASES: Record<string, string> = {
  py: 'python',
  js: 'javascript',
  node: 'javascript',
  ts: 'typescript',
  htm: 'html',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  'c++': 'cpp',
  rs: 'rust',
  md: 'markdown',
  yml: 'yaml',
};

let highlighterPromise: Promise<Highlighter> | null = null;

function getHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: ['github-light', 'github-dark'],
      langs: [...PRELOADED_LANGS],
    });
  }
  return highlighterPromise;
}

export function normalizeLanguageId(lang: string): string {
  const clean = (lang || '').trim().toLowerCase();
  return LANG_ALIASES[clean] || clean || 'text';
}

export function formatLanguageLabel(lang: string): string {
  const normalized = normalizeLanguageId(lang);
  const labels: Record<string, string> = {
    python: 'Python',
    javascript: 'JavaScript',
    typescript: 'TypeScript',
    html: 'HTML',
    css: 'CSS',
    jsx: 'JSX',
    tsx: 'TSX',
    java: 'Java',
    c: 'C',
    cpp: 'C++',
    csharp: 'C#',
    json: 'JSON',
    bash: 'Bash',
    sql: 'SQL',
    rust: 'Rust',
    go: 'Go',
    markdown: 'Markdown',
    yaml: 'YAML',
    text: 'Text',
    plaintext: 'Text',
  };
  return labels[normalized] || (normalized ? normalized.charAt(0).toUpperCase() + normalized.slice(1) : 'Text');
}

export async function highlightCodeToHtml(code: string, lang: string): Promise<string | null> {
  const normalized = normalizeLanguageId(lang);
  if (normalized === 'text' || normalized === 'plaintext') {
    return null;
  }

  try {
    const highlighter = await getHighlighter();
    const loadedLangs = highlighter.getLoadedLanguages();
    if (!loadedLangs.includes(normalized)) {
      try {
        await highlighter.loadLanguage(normalized as any);
      } catch {
        return null;
      }
    }

    return highlighter.codeToHtml(code, {
      lang: normalized,
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      defaultColor: false,
    });
  } catch {
    return null;
  }
}
