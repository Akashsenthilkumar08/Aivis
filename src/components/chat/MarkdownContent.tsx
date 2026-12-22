import React, { useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { CodeBlockRunner } from './CodeBlockRunner';

interface MarkdownContentProps {
  content: string;
  isStreaming?: boolean;
}

interface HoverCardData {
  title: string;
  subtitle: string;
  href: string;
  domain: string;
  favicon: string;
}

function parseLinkPreview(href?: string, label?: string): HoverCardData | null {
  if (!href) return null;
  try {
    const url = new URL(href);
    const domain = url.hostname.replace(/^www\./, '');
    return {
      title: (label || domain).slice(0, 60),
      subtitle: url.pathname && url.pathname !== '/' ? `${domain}${url.pathname.slice(0, 48)}` : domain,
      href,
      domain,
      favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
    };
  } catch {
    return null;
  }
}

const HoverPreviewLink: React.FC<{
  href?: string;
  children: React.ReactNode;
}> = ({ href, children }) => {
  const [visible, setVisible] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const labelText =
    typeof children === 'string'
      ? children
      : Array.isArray(children)
        ? children.map((c) => (typeof c === 'string' ? c : '')).join('')
        : '';
  const preview = useMemo(() => parseLinkPreview(href, labelText), [href, labelText]);

  const updatePos = useCallback((e: React.MouseEvent) => {
    const cardW = 280;
    const cardH = 110;
    const gap = 16;
    let x = e.clientX - cardW / 2;
    let y = e.clientY - cardH - gap;
    if (x + cardW > window.innerWidth - 16) x = window.innerWidth - cardW - 16;
    if (x < 16) x = 16;
    if (y < 16) y = e.clientY + gap;
    setPos({ x, y });
  }, []);

  return (
    <>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        onMouseEnter={(e) => {
          if (!preview) return;
          setVisible(true);
          updatePos(e);
        }}
        onMouseMove={(e) => {
          if (visible) updatePos(e);
        }}
        onMouseLeave={() => setVisible(false)}
        className="group/hlink relative inline-flex items-center gap-0.5 font-semibold text-[var(--text)] transition-colors duration-200"
      >
        <span>{children}</span>
        <ExternalLink className="size-3 opacity-60 shrink-0 group-hover/hlink:opacity-100 transition-opacity" />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 -bottom-[2px] h-[2px] w-0 transition-[width] duration-300 ease-out group-hover/hlink:w-full"
          style={{
            background: 'linear-gradient(90deg, #ff6b6b, #feca57, #48dbfb)',
          }}
        />
      </a>
      {visible &&
        preview &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[1000] w-[280px] rounded-2xl border border-white/10 bg-[#1a1a1a]/95 p-2.5 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.8),0_0_40px_rgba(255,107,107,0.08)] backdrop-blur-md transition-opacity duration-150"
            style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
          >
            <div className="flex items-center gap-2.5 rounded-xl bg-black/30 p-2.5">
              <img
                src={preview.favicon}
                alt={preview.domain}
                className="size-9 rounded-lg bg-white/10 p-1 object-contain shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold text-white">
                  {preview.title}
                </div>
                <div className="truncate text-[11px] text-zinc-400">
                  {preview.subtitle}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

const EMOJI_REGEX = /[\p{Extended_Pictographic}\uFE0F\u200D]/gu;

function stripEmojiFromText(text: string): string {
  return text.replace(EMOJI_REGEX, '').replace(/^\s+/, '');
}

function stripEmojiFromChildren(children: React.ReactNode): React.ReactNode {
  return React.Children.map(children, (child) => {
    if (typeof child === 'string') {
      return stripEmojiFromText(child);
    }
    if (React.isValidElement<{ children?: React.ReactNode }>(child) && child.props.children) {
      return React.cloneElement(child, {
        ...child.props,
        children: stripEmojiFromChildren(child.props.children),
      });
    }
    return child;
  });
}

/**
 * Escapes an unclosed trailing $$ or $ when streaming so half-written formulas
 * render as plain text instead of flashing KaTeX errors or broken layout.
 */
function neutralizeUnclosedMath(segment: string): string {
  // Check display math ($$)
  const doublePositions: number[] = [];
  for (let i = 0; i < segment.length - 1; i++) {
    if (segment[i] === '\\') {
      i++;
      continue;
    }
    if (segment[i] === '$' && segment[i + 1] === '$') {
      doublePositions.push(i);
      i++;
    }
  }

  let out = segment;
  if (doublePositions.length % 2 === 1) {
    const lastIdx = doublePositions[doublePositions.length - 1];
    out = out.slice(0, lastIdx) + '\\$\\$' + out.slice(lastIdx + 2);
  }

  // Check single inline $ outside $$...$$ on the trailing line
  const lastNewline = out.lastIndexOf('\n');
  const head = lastNewline >= 0 ? out.slice(0, lastNewline + 1) : '';
  const tail = lastNewline >= 0 ? out.slice(lastNewline + 1) : out;

  const singlePositions: number[] = [];
  for (let i = 0; i < tail.length; i++) {
    if (tail[i] === '\\') {
      i++;
      continue;
    }
    if (tail[i] === '$') {
      if (tail[i + 1] === '$') {
        i++;
        continue;
      }
      singlePositions.push(i);
    }
  }

  if (singlePositions.length % 2 === 1) {
    const lastSingle = singlePositions[singlePositions.length - 1];
    const fixedTail = tail.slice(0, lastSingle) + '\\$' + tail.slice(lastSingle + 1);
    out = head + fixedTail;
  }

  return out;
}

function preprocessNonCodeSegment(segment: string, isStreaming: boolean): string {
  // (a) Convert matched \[ ... \] to $$ ... $$ and matched \( ... \) to $ ... $
  let result = segment
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => `\n$$\n${inner.trim()}\n$$\n`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, inner) => `$${inner}$`);

  // (b) Preserve <br/> only inside table rows (lines starting with |); strip literal <br> and all other HTML tags elsewhere
  result = result
    .split('\n')
    .map((line) => {
      const isTableRow = line.trimStart().startsWith('|');
      return line.replace(/<\/?([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^>]*)?\/?>/g, (full, tagName: string) => {
        if (isTableRow && tagName.toLowerCase() === 'br' && !full.startsWith('</')) {
          return '<br/>';
        }
        return '';
      });
    })
    .join('\n');

  // (c) While streaming, keep unfinished math spans as plain text until closing delimiter arrives
  if (isStreaming) {
    result = neutralizeUnclosedMath(result);
  }

  return result;
}

/**
 * Preprocesses markdown outside fenced code blocks and inline code spans.
 */
export function preprocessMarkdown(raw: string, isStreaming = false): string {
  if (!raw) return '';

  // Match fenced code blocks (including unclosed trailing fenced block while streaming) or inline code spans
  const codeTokenRegex =
    /(?:^|\r?\n)[ \t]*(`{3,}|~{3,})[^\n\r]*(?:\r?\n[\s\S]*?(?:\r?\n[ \t]*\1[ \t]*(?=\r?\n|$)|$))|`[^`\n]+`/g;

  let out = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeTokenRegex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      out += preprocessNonCodeSegment(raw.slice(lastIndex, match.index), isStreaming);
    }
    out += match[0];
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < raw.length) {
    out += preprocessNonCodeSegment(raw.slice(lastIndex), isStreaming);
  }

  return out;
}

const DisplayMathBlock: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);

  const handleCopyLatex = () => {
    const tex =
      containerRef.current?.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim() ||
      '';
    if (!tex) return;
    navigator.clipboard.writeText(tex);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      ref={containerRef}
      className={`group relative my-3 w-full overflow-x-auto rounded-[var(--radius-sm)] py-1 text-center ${className || ''}`}
    >
      <button
        type="button"
        onClick={handleCopyLatex}
        aria-label="Copy LaTeX"
        title="Copy LaTeX"
        className="absolute top-1 right-1 z-10 inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono-code text-[11px] text-[var(--muted)] opacity-0 transition-opacity duration-150 group-hover:opacity-100 focus:opacity-100 hover:border-[var(--border-strong)] hover:text-[var(--text)] cursor-pointer"
      >
        {copied ? (
          <>
            <Check className="size-3 text-[var(--signal)]" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="size-3" />
            <span>Copy LaTeX</span>
          </>
        )}
      </button>
      {children}
    </div>
  );
};

export const MarkdownContent: React.FC<MarkdownContentProps> = ({
  content,
  isStreaming = false,
}) => {
  const processed = useMemo(
    () => preprocessMarkdown(content, isStreaming),
    [content, isStreaming]
  );

  let codeBlockCounter = 0;

  return (
    <div className="max-w-[720px] space-y-2.5 text-[15.5px] leading-[1.7] text-[var(--text)]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          rehypeRaw,
          [
            rehypeKatex,
            {
              throwOnError: false,
              strict: false,
              errorColor: 'var(--muted)',
            },
          ],
        ]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-[28px] mb-[10px] text-[19px] font-semibold text-[var(--text)]">
              {stripEmojiFromChildren(children)}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-[28px] mb-[10px] text-[17px] font-semibold text-[var(--text)]">
              {stripEmojiFromChildren(children)}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-[28px] mb-[10px] text-[17px] font-semibold text-[var(--text)]">
              {stripEmojiFromChildren(children)}
            </h3>
          ),
          h4: ({ children }) => (
            <h4 className="mt-[20px] mb-[8px] text-[15.5px] font-semibold text-[var(--text)]">
              {stripEmojiFromChildren(children)}
            </h4>
          ),
          p: ({ children }) => (
            <p className="text-[15.5px] leading-[1.7] text-[var(--text)]">{children}</p>
          ),
          em: ({ children }) => <em className="italic text-[var(--text)]">{children}</em>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[var(--text)] relative inline-block cursor-default hover:after:w-full after:content-[''] after:absolute after:left-0 after:-bottom-[1px] after:h-[1.5px] after:w-0 after:transition-[width] after:duration-300 after:bg-gradient-to-r after:from-[#ff6b6b] after:via-[#feca57] after:to-[#48dbfb]">
              {children}
            </strong>
          ),
          hr: () => null,
          blockquote: ({ children }) => (
            <blockquote className="my-2 border-l-2 border-[var(--border-strong)] pl-3.5 py-0.5 text-[14.5px] italic text-[var(--muted)]">
              {children}
            </blockquote>
          ),
          ul: ({ children }) => (
            <ul className="my-2 space-y-2 pl-5 list-disc marker:text-[var(--muted)] marker:text-[12px] text-[15.5px] leading-[1.7] text-[var(--text)]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 space-y-2 pl-5 list-decimal [&>li::marker]:font-bold [&>li::marker]:text-[var(--text)] text-[15.5px] leading-[1.7] text-[var(--text)]">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="leading-[1.7]">{children}</li>,
          a: ({ href, children }) => (
            <HoverPreviewLink href={href}>{children}</HoverPreviewLink>
          ),
          table: ({ children }) => (
            <div className="my-3 w-full overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]/40">
              <table className="w-full border-collapse text-left text-[13.5px]">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-[var(--surface-2)]">{children}</thead>,
          tbody: ({ children }) => <tbody>{children}</tbody>,
          tr: ({ children }) => (
            <tr className="border-b last:border-b-0 border-[var(--border)]">{children}</tr>
          ),
          th: ({ children }) => (
            <th className="min-w-[180px] border-r last:border-r-0 border-[var(--border)] px-3.5 py-2 font-semibold text-[var(--text)] align-top">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="min-w-[180px] border-r last:border-r-0 border-[var(--border)] px-3.5 py-2.5 text-[var(--text)] align-top leading-[1.6]">
              {children}
            </td>
          ),
          div: ({ className, children, ...props }) => {
            if (typeof className === 'string' && className.includes('math-display')) {
              return <DisplayMathBlock className={className}>{children}</DisplayMathBlock>;
            }
            return (
              <div className={className} {...props}>
                {children}
              </div>
            );
          },
          pre: ({ children }) => {
            const childArray = React.Children.toArray(children);
            const firstChild = childArray[0];
            if (React.isValidElement<{ className?: string; children?: React.ReactNode }>(firstChild)) {
              const cls = firstChild.props.className || '';
              if (cls.includes('math-display') || cls.includes('language-math')) {
                return <DisplayMathBlock>{children}</DisplayMathBlock>;
              }
              const langMatch = cls.match(/language-([a-zA-Z0-9_+#.-]+)/);
              const lang = langMatch ? langMatch[1] : 'text';
              const rawCode =
                typeof firstChild.props.children === 'string'
                  ? firstChild.props.children
                  : String(firstChild.props.children || '');
              const blockId = `code-${codeBlockCounter++}`;
              return (
                <CodeBlockRunner
                  code={rawCode.replace(/\n$/, '')}
                  language={lang}
                  id={blockId}
                />
              );
            }
            return (
              <pre className="my-2 overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono-code text-[13px]">
                {children}
              </pre>
            );
          },
          code: ({ className, children, ...props }) => {
            const isBlock = typeof className === 'string' && className.includes('language-');
            if (isBlock) {
              return (
                <code className={className} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <code
                style={{ fontFamily: 'var(--font-mono)' }}
                className="rounded-[4px] bg-[var(--surface-2)] px-[6px] py-[2px] text-[0.9em] text-[var(--text)]"
                {...props}
              >
                {children}
              </code>
            );
          },
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
};
