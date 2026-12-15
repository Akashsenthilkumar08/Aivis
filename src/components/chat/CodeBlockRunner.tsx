import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import {
  formatLanguageLabel,
  highlightCodeToHtml,
  normalizeLanguageId,
} from '../../utils/shikiHighlighter';

interface CodeBlockRunnerProps {
  code: string;
  language: string;
  id: string;
}

interface RunOutput {
  stdout?: string;
  stderr?: string;
  compile_output?: string;
}

const EXECUTABLE_LANGS = new Set(['python', 'javascript', 'typescript']);
const WEB_PREVIEW_LANGS = new Set(['html', 'css', 'jsx', 'tsx']);

function isWebOnlyJs(code: string): boolean {
  return /\b(document\.|window\.|createElement|getElementById|querySelector|canvas\.getContext|ReactDOM)\b/i.test(
    code
  );
}

function cleanDisplayCode(raw: string): string {
  const stripped = raw
    .replace(/^\s*`{3,}[a-zA-Z0-9_+#.-]*[ \t]*\r?\n/, '')
    .replace(/\r?\n[ \t]*`{3,}[ \t]*$/, '');
  return stripped
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+$/, ''))
    .join('\n');
}

function buildErrorCaptureScript(previewId: string): string {
  const safeId = JSON.stringify(previewId);
  return `<script>
(function(){
  var pid = ${safeId};
  function send(msg){
    try { window.parent.postMessage({ type: 'aivis-preview-error', previewId: pid, message: String(msg) }, '*'); } catch(e){}
  }
  window.addEventListener('error', function(e){
    send(e && e.message ? e.message + (e.lineno ? ' (line ' + e.lineno + ')' : '') : 'Runtime error');
  });
  window.addEventListener('unhandledrejection', function(e){
    var r = e && e.reason;
    send(r && r.message ? r.message : String(r || 'Unhandled promise rejection'));
  });
  var origErr = console.error;
  console.error = function(){
    try {
      var parts = Array.prototype.slice.call(arguments).map(function(a){
        return typeof a === 'object' ? JSON.stringify(a) : String(a);
      });
      send(parts.join(' '));
    } catch(e){}
    if (origErr) return origErr.apply(console, arguments);
  };
})();
</script>`;
}

function buildPreviewSrcdoc(code: string, lang: string, previewId: string): string {
  const capture = buildErrorCaptureScript(previewId);

  if (lang === 'css') {
    return `<!doctype html><html><head><meta charset="utf-8"/>${capture}<style>${code}</style></head><body><div class="preview-root" style="padding:16px;font-family:system-ui,sans-serif;">CSS Preview Ready</div></body></html>`;
  }

  if (lang === 'javascript' || lang === 'jsx' || lang === 'tsx') {
    return `<!doctype html><html><head><meta charset="utf-8"/>${capture}</head><body><div id="root"></div><div id="app"></div><script>${code}</script></body></html>`;
  }

  // HTML
  if (/<head[\s>]/i.test(code)) {
    return code.replace(/<head([^>]*)>/i, `<head$1>${capture}`);
  }
  if (/<html[\s>]/i.test(code)) {
    return code.replace(/<html([^>]*)>/i, `<html$1><head>${capture}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8"/>${capture}</head><body>${code}</body></html>`;
}

export const CodeBlockRunner: React.FC<CodeBlockRunnerProps> = ({ code, language, id }) => {
  const normalizedLang = normalizeLanguageId(language);
  const displayLangLabel = formatLanguageLabel(language);
  const cleanedCode = useMemo(() => cleanDisplayCode(code), [code]);

  const supportsPreview =
    WEB_PREVIEW_LANGS.has(normalizedLang) ||
    (normalizedLang === 'javascript' && isWebOnlyJs(cleanedCode));
  const supportsRun = false;

  const [highlightedHtml, setHighlightedHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [hasMoreBelow, setHasMoreBelow] = useState(false);

  // Run output state
  const [isRunning, setIsRunning] = useState(false);
  const [outputOpen, setOutputOpen] = useState(false);
  const [output, setOutput] = useState<RunOutput | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Web preview state
  const [showPreview, setShowPreview] = useState(false);
  const [isPreviewExpanded, setIsPreviewExpanded] = useState(false);
  const [previewErrors, setPreviewErrors] = useState<string[]>([]);
  const [showErrorDetails, setShowErrorDetails] = useState(false);

  const scrollBodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setHighlightedHtml(null);
    highlightCodeToHtml(cleanedCode, normalizedLang).then((html) => {
      if (!cancelled && html) {
        setHighlightedHtml(html);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [cleanedCode, normalizedLang]);

  const updateScrollFade = useCallback(() => {
    const el = scrollBodyRef.current;
    if (!el) return;
    const more = el.scrollHeight - el.clientHeight - el.scrollTop > 6;
    setHasMoreBelow(more);
  }, []);

  useEffect(() => {
    updateScrollFade();
  }, [cleanedCode, highlightedHtml, updateScrollFade]);

  useEffect(() => {
    if (!showPreview) return;
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'aivis-preview-error' && e.data?.previewId === id && e.data?.message) {
        setPreviewErrors((prev) =>
          prev.includes(e.data.message) ? prev : [...prev, String(e.data.message)]
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [showPreview, id]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cleanedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleStopRun = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsRunning(false);
  };

  const handleRun = async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setOutputOpen(true);
    setIsRunning(true);
    setOutput(null);

    try {
      const response = await fetch('/api/ide/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: normalizedLang,
          source_code: cleanedCode,
          stdin: '',
        }),
        signal: controller.signal,
      });

      const text = await response.text();
      const data = text ? JSON.parse(text) : {};
      setOutput({
        stdout: data.stdout || '',
        stderr: data.stderr || '',
        compile_output: data.compile_output || '',
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setOutput({ stderr: 'Execution stopped.' });
      } else {
        setOutput({ stderr: `Execution error: ${err?.message || 'Failed to run code'}` });
      }
    } finally {
      setIsRunning(false);
      abortControllerRef.current = null;
    }
  };

  const srcdoc = useMemo(
    () => (showPreview ? buildPreviewSrcdoc(cleanedCode, normalizedLang, id) : ''),
    [showPreview, cleanedCode, normalizedLang, id]
  );

  const handleOpenInNewTab = () => {
    const html = buildPreviewSrcdoc(cleanedCode, normalizedLang, id);
    const blob = new Blob([html], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const errorText = [output?.compile_output, output?.stderr].filter(Boolean).join('\n').trim();
  const stdoutText = (output?.stdout || '').trimEnd();

  return (
    <div className="my-4">
      <div className="code-block-card relative overflow-hidden rounded-[16px] bg-[var(--surface-2)]">
        {/* Slim 44px Header (no divider line) */}
        <div className="flex h-[44px] items-center justify-between px-4 select-none">
          <div className="flex items-center gap-2 min-w-0">
            <Code2 className="size-4 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            <span className="text-[14px] font-medium text-[var(--text)] truncate">
              {displayLangLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {supportsPreview && (
              <button
                type="button"
                onClick={() => {
                  setPreviewErrors([]);
                  setShowErrorDetails(false);
                  setShowPreview((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors duration-150 cursor-pointer ${
                  showPreview
                    ? 'bg-[var(--text)] text-[var(--bg)]'
                    : 'bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <Eye className="size-3.5" aria-hidden="true" />
                <span>{showPreview ? 'Hide Preview' : 'Preview'}</span>
              </button>
            )}

            {supportsRun && (
              <button
                type="button"
                onClick={isRunning ? handleStopRun : handleRun}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1 text-[12.5px] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors duration-150 cursor-pointer"
                title={isRunning ? 'Stop execution' : `Run ${displayLangLabel}`}
              >
                {isRunning ? (
                  <>
                    <Square className="size-3 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Play className="size-3 fill-current" aria-hidden="true" />
                    <span>Run</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? 'Copied' : 'Copy code'}
              title={copied ? 'Copied' : 'Copy code'}
              className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
            >
              {copied ? (
                <Check className="size-4 text-[var(--signal)]" aria-hidden="true" />
              ) : (
                <Copy className="size-4" aria-hidden="true" />
              )}
              <span className="sr-only" aria-live="polite">
                {copied ? 'Copied' : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Code Body */}
        <div className="relative">
          <div
            ref={scrollBodyRef}
            onScroll={updateScrollFade}
            className="code-scroll max-h-[540px] overflow-auto px-5 py-4 font-mono-code text-[13.5px] leading-[1.65] text-[var(--text)]"
          >
            {highlightedHtml ? (
              <div
                className="whitespace-pre"
                dangerouslySetInnerHTML={{ __html: highlightedHtml }}
              />
            ) : (
              <pre className="m-0 whitespace-pre font-mono-code text-[13.5px] leading-[1.65] text-[var(--text)]">
                <code>{cleanedCode}</code>
              </pre>
            )}
          </div>

          {hasMoreBelow && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[var(--surface-2)] to-transparent"
            />
          )}
        </div>
      </div>

      {/* Inline Run Output */}
      {outputOpen && (
        <div className="mt-2 overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex h-9 items-center justify-between border-b border-[var(--border)] px-3.5 text-[12px] select-none">
            <div className="flex items-center gap-2 font-medium text-[var(--text)]">
              {isRunning && (
                <Loader2 className="size-3.5 animate-spin text-[var(--signal)]" aria-hidden="true" />
              )}
              <span>Output</span>
            </div>
            <div className="flex items-center gap-1">
              {isRunning && (
                <button
                  type="button"
                  onClick={handleStopRun}
                  className="inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11.5px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
                >
                  <Square className="size-3 fill-current" />
                  <span>Stop</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOutput(null)}
                aria-label="Clear output"
                title="Clear output"
                className="inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11.5px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
              >
                <RotateCcw className="size-3" />
                <span>Clear</span>
              </button>
              <button
                type="button"
                onClick={() => setOutputOpen(false)}
                aria-label="Close output"
                title="Close output"
                className="flex size-6 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-[260px] overflow-auto px-4 py-3 font-mono-code text-[13px] leading-[1.6]">
            {isRunning && !output && (
              <span className="text-[var(--muted)]">Running {displayLangLabel}…</span>
            )}
            {stdoutText && (
              <pre className="m-0 whitespace-pre-wrap break-words text-[var(--text)]">
                {stdoutText}
              </pre>
            )}
            {errorText && (
              <pre className="m-0 mt-1 whitespace-pre-wrap break-words text-rose-500/90 dark:text-rose-400/90">
                {errorText}
              </pre>
            )}
            {!isRunning && output && !stdoutText && !errorText && (
              <span className="text-[var(--muted)]">(no output)</span>
            )}
          </div>
        </div>
      )}

      {/* Sandboxed Web Preview */}
      {showPreview && supportsPreview && (
        <div className="mt-2 overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex h-9 items-center justify-between border-b border-[var(--border)] px-3 text-[12px] select-none">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[var(--muted)]">Preview</span>
              {previewErrors.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowErrorDetails((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-500 dark:text-rose-400 cursor-pointer"
                >
                  <AlertCircle className="size-3" />
                  <span>
                    {previewErrors.length} {previewErrors.length === 1 ? 'error' : 'errors'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsPreviewExpanded((v) => !v)}
                aria-label={isPreviewExpanded ? 'Collapse preview' : 'Expand preview'}
                title={isPreviewExpanded ? 'Collapse preview' : 'Expand preview'}
                className="flex size-7 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
              >
                {isPreviewExpanded ? (
                  <Minimize2 className="size-3.5" />
                ) : (
                  <Maximize2 className="size-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handleOpenInNewTab}
                aria-label="Open in new tab"
                title="Open in new tab"
                className="flex size-7 items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] cursor-pointer"
              >
                <ExternalLink className="size-3.5" />
              </button>
            </div>
          </div>

          {showErrorDetails && previewErrors.length > 0 && (
            <div className="border-b border-[var(--border)] bg-rose-500/5 px-3.5 py-2 font-mono-code text-[12px] text-rose-500 dark:text-rose-400 space-y-1">
              {previewErrors.map((errMsg, idx) => (
                <div key={idx}>{errMsg}</div>
              ))}
            </div>
          )}

          <iframe
            title={`Preview ${displayLangLabel}`}
            sandbox="allow-scripts"
            srcDoc={srcdoc}
            className={`w-full border-0 bg-white resize-y ${
              isPreviewExpanded ? 'h-[75vh] min-h-[420px]' : 'h-[420px] min-h-[240px]'
            }`}
          />
        </div>
      )}
    </div>
  );
};
