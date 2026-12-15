import { createHighlighterCore, type HighlighterCore } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import githubLight from 'shiki/themes/github-light.mjs';
import githubDark from 'shiki/themes/github-dark.mjs';
import python from 'shiki/langs/python.mjs';
import javascript from 'shiki/langs/javascript.mjs';
import typescript from 'shiki/langs/typescript.mjs';
import html from 'shiki/langs/html.mjs';
import css from 'shiki/langs/css.mjs';
import jsx from 'shiki/langs/jsx.mjs';
import tsx from 'shiki/langs/tsx.mjs';
import java from 'shiki/langs/java.mjs';
import c from 'shiki/langs/c.mjs';
import cpp from 'shiki/langs/cpp.mjs';
import json from 'shiki/langs/json.mjs';
import bash from 'shiki/langs/bash.mjs';
import sql from 'shiki/langs/sql.mjs';
import rust from 'shiki/langs/rust.mjs';
import go from 'shiki/langs/go.mjs';
import markdown from 'shiki/langs/markdown.mjs';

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

let highlighterPromise: Promise<HighlighterCore> | null = null;

function getHighlighter(): Promise<HighlighterCore> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighterCore({
      themes: [githubLight, githubDark],
      langs: [python, javascript, typescript, html, css, jsx, tsx, java, c, cpp, json, bash, sql, rust, go, markdown],
      engine: createJavaScriptRegexEngine(),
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
      return null;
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
