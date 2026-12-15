import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Play,
  RotateCcw,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  Code2,
  Eye,
  Terminal,
  Columns,
  RefreshCw,
  ExternalLink,
  Smartphone,
  Monitor,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import {
  SandpackProvider,
  SandpackLayout,
  SandpackCodeEditor,
  SandpackPreview,
  SandpackConsole,
} from '@codesandbox/sandpack-react';

export interface SandpackPlaygroundProps {
  code: string;
  language: string;
  id?: string;
  className?: string;
}

export function isSandpackSupported(lang: string, code?: string): boolean {
  const l = (lang || '').trim().toLowerCase();
  if ([
    'html',
    'htm',
    'svg',
    'css',
    'javascript',
    'js',
    'typescript',
    'ts',
    'react',
    'jsx',
    'tsx',
  ].includes(l)) {
    return true;
  }
  // Auto-detect web code even if language tag was generic or omitted
  if (code && /<!doctype html|<html|<head|<body|<style|<script|<div[\s>]|document\.getElementById/i.test(code)) {
    return true;
  }
  return false;
}

interface ConsoleEntry {
  id: string;
  level: 'log' | 'error' | 'warn' | 'info';
  message: string;
  timestamp: string;
}

export const SandpackPlayground: React.FC<SandpackPlaygroundProps> = ({
  code: initialCode,
  language = 'html',
  id,
  className = '',
}) => {
  const cleanLang = (language || 'html').trim().toLowerCase();
  const isReact = cleanLang === 'react' || cleanLang === 'jsx' || cleanLang === 'tsx';

  // User state
  const isWebCode = cleanLang === 'html' || cleanLang === 'htm' || cleanLang === 'svg' || /<!doctype html|<html|<body|<div[\s>]/i.test(initialCode);
  const [currentCode, setCurrentCode] = useState(initialCode);
  const [executedCode, setExecutedCode] = useState(initialCode);
  const [activeTab, setActiveTab] = useState<'split' | 'code' | 'preview' | 'console'>(
    isWebCode ? 'preview' : 'code'
  );
  const [isExpanded, setIsExpanded] = useState(false);
  const [deviceMode, setDeviceMode] = useState<'desktop' | 'mobile'>('desktop');
  const [copied, setCopied] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleEntry[]>([]);
  const [previewKey, setPreviewKey] = useState(0);

  const iframeRef = useRef<HTMLIFrameElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setCurrentCode(initialCode);
    setExecutedCode(initialCode);
  }, [initialCode]);

  // Capture iframe console events
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data && e.data.type === 'PREVIEW_CONSOLE') {
        setConsoleLogs((prev) => [
          ...prev.slice(-49),
          {
            id: `log_${Date.now()}_${Math.random()}`,
            level: e.data.level || 'log',
            message: e.data.message || '',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          },
        ]);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Copy code handler
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  // Run code handler
  const handleRun = () => {
    setIsRunning(true);
    setExecutedCode(currentCode);
    setPreviewKey((k) => k + 1);

    if (activeTab === 'code') {
      setActiveTab('split');
    }

    setTimeout(() => {
      setIsRunning(false);
    }, 300);
  };

  // Reset to original AI code
  const handleReset = () => {
    setCurrentCode(initialCode);
    setExecutedCode(initialCode);
    setConsoleLogs([]);
    setPreviewKey((k) => k + 1);
  };

  // Open preview in new browser tab
  const handleOpenExternal = () => {
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(buildLiveDoc(executedCode, cleanLang));
      win.document.close();
    }
  };

  // Build standalone live HTML document
  const liveDoc = useMemo(() => {
    return buildLiveDoc(executedCode, cleanLang);
  }, [executedCode, cleanLang]);

  const lines = currentCode.split('\n');
  const heightClass = isExpanded ? 'h-[750px]' : 'h-[540px]';

  return (
    <div
      className={`my-4 overflow-hidden rounded-2xl border border-slate-700/80 bg-[#171923] shadow-2xl transition-all ${
        isExpanded ? 'ring-2 ring-indigo-500/50 shadow-indigo-950/50' : ''
      } ${className}`}
    >
      {/* ── Modern macOS-Style Window Header Bar ──────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#13151f] px-4 py-2.5 text-xs select-none">
        {/* Left: Window Dots + Language Badge + Filename */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-rose-500/80 hover:bg-rose-500 transition-colors" />
            <span className="size-2.5 rounded-full bg-amber-500/80 hover:bg-amber-500 transition-colors" />
            <span className="size-2.5 rounded-full bg-emerald-500/80 hover:bg-emerald-500 transition-colors" />
          </div>

          <div className="h-3.5 w-[1px] bg-white/10 mx-0.5" />

          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider font-bold text-indigo-300 bg-indigo-950/80 px-2 py-0.5 rounded-md border border-indigo-500/30">
              {cleanLang.toUpperCase()}
            </span>
            <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
              {cleanLang === 'css' ? 'styles.css' : isReact ? 'App.jsx' : 'index.html'}
            </span>
          </div>
        </div>

        {/* Center: View Switcher Segmented Tabs */}
        <div className="flex items-center rounded-xl bg-black/40 border border-white/10 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setActiveTab('split')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
              activeTab === 'split'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Split Editor & Preview"
          >
            <Columns className="size-3.5" />
            <span className="hidden sm:inline">Split</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('code')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
              activeTab === 'code'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Code Editor"
          >
            <Code2 className="size-3.5" />
            <span>Code</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('preview')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
              activeTab === 'preview'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Live Preview"
          >
            <Eye className="size-3.5" />
            <span>Preview</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('console')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium transition-all cursor-pointer relative ${
              activeTab === 'console'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-white'
            }`}
            title="Console Output"
          >
            <Terminal className="size-3.5" />
            <span className="hidden sm:inline">Console</span>
            {consoleLogs.length > 0 && (
              <span className="size-1.5 rounded-full bg-indigo-400 animate-pulse ml-0.5" />
            )}
          </button>
        </div>

        {/* Right: Actions (Run, Reset, Copy, Expand) */}
        <div className="flex items-center gap-1.5">
          {/* RUN BUTTON */}
          <button
            type="button"
            onClick={handleRun}
            disabled={isRunning}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white px-3 py-1 text-xs font-semibold shadow-md shadow-emerald-600/20 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            title="Run code and update preview"
          >
            <Play className={`size-3 fill-current ${isRunning ? 'animate-spin' : ''}`} />
            <span>{isRunning ? 'Running...' : 'Run'}</span>
          </button>

          {/* RESET BUTTON */}
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white px-2 py-1 text-xs font-medium border border-white/10 transition-colors cursor-pointer"
            title="Reset to original code"
          >
            <RotateCcw className="size-3" />
            <span className="hidden md:inline">Reset</span>
          </button>

          {/* COPY BUTTON */}
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-center gap-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white px-2 py-1 text-xs font-medium border border-white/10 transition-colors cursor-pointer"
            title="Copy current code"
          >
            {copied ? (
              <>
                <Check className="size-3 text-emerald-400" />
                <span className="text-emerald-400 font-medium">Copied</span>
              </>
            ) : (
              <>
                <Copy className="size-3" />
                <span className="hidden md:inline">Copy</span>
              </>
            )}
          </button>

          {/* EXPAND BUTTON */}
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center justify-center size-7 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer"
            title={isExpanded ? 'Collapse playground' : 'Expand playground'}
          >
            {isExpanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
        </div>
      </div>

      {/* ── Main Workspace Body ─────────────────────────────────────────────── */}
      <div className={`relative w-full ${heightClass} flex flex-col md:flex-row overflow-hidden bg-[#171923]`}>
        {/* VIEW 1: Split or Code Mode (Editor) */}
        {(activeTab === 'split' || activeTab === 'code') && (
          <div
            className={`flex flex-col h-full overflow-hidden bg-[#171923] ${
              activeTab === 'split' ? 'w-full md:w-1/2 border-b md:border-b-0 md:border-r border-white/10' : 'w-full'
            }`}
          >
            {/* Editor Sub-header */}
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-white/5 bg-[#141620] text-[11px] text-slate-400 font-mono">
              <span className="flex items-center gap-1.5">
                <Code2 className="size-3 text-indigo-400" />
                <span>Editable Source</span>
              </span>
              <span>{lines.length} lines</span>
            </div>

            {/* Editable Code Editor Area with Line Numbers */}
            <div className="flex flex-1 min-h-0 overflow-hidden font-mono text-xs sm:text-[13px] leading-relaxed relative">
              {/* Line Numbers Column */}
              <div className="w-10 sm:w-12 shrink-0 py-3 select-none text-slate-600 text-right pr-3 font-mono border-r border-white/5 bg-[#141622]/50 code-scroll overflow-hidden">
                {lines.map((_, i) => (
                  <div key={i} className="leading-6">
                    {i + 1}
                  </div>
                ))}
              </div>

              {/* Editable Textarea overlaid on styled pre */}
              <div className="flex-1 min-w-0 relative h-full">
                <textarea
                  ref={textareaRef}
                  value={currentCode}
                  onChange={(e) => setCurrentCode(e.target.value)}
                  spellCheck={false}
                  className="w-full h-full p-3 font-mono text-slate-200 bg-transparent resize-none focus:outline-none leading-6 code-scroll whitespace-pre overflow-auto"
                />
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: Split or Preview Mode (Live Preview) */}
        {(activeTab === 'split' || activeTab === 'preview') && (
          <div
            className={`flex flex-col h-full overflow-hidden bg-slate-900 ${
              activeTab === 'split' ? 'w-full md:w-1/2' : 'w-full'
            }`}
          >
            {/* Browser Window Chrome Toolbar */}
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-white/10 bg-[#161824] text-xs text-slate-400">
              {/* Browser Address Bar */}
              <div className="flex items-center gap-1.5 flex-1 min-w-0 max-w-sm rounded-lg bg-black/40 border border-white/10 px-2.5 py-1 text-[11px] text-slate-300">
                <ShieldCheck className="size-3 text-emerald-400 shrink-0" />
                <span className="truncate font-mono">http://localhost:3000/preview</span>
              </div>

              {/* Device Mode + Popout Controls */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDeviceMode('desktop')}
                  className={`p-1 rounded-md transition-colors ${
                    deviceMode === 'desktop' ? 'text-indigo-400 bg-white/10' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Desktop View"
                >
                  <Monitor className="size-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setDeviceMode('mobile')}
                  className={`p-1 rounded-md transition-colors ${
                    deviceMode === 'mobile' ? 'text-indigo-400 bg-white/10' : 'text-slate-400 hover:text-white'
                  }`}
                  title="Mobile View (375px)"
                >
                  <Smartphone className="size-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewKey((k) => k + 1)}
                  className="p-1 rounded-md text-slate-400 hover:text-white transition-colors"
                  title="Reload preview"
                >
                  <RefreshCw className="size-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleOpenExternal}
                  className="p-1 rounded-md text-slate-400 hover:text-white transition-colors"
                  title="Open in new window"
                >
                  <ExternalLink className="size-3.5" />
                </button>
              </div>
            </div>

            {/* Live Iframe Sandbox Container */}
            <div className="flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center bg-slate-950/60 p-2">
              <div
                className={`h-full transition-all duration-300 rounded-xl overflow-hidden shadow-2xl border border-white/10 bg-white ${
                  deviceMode === 'mobile' ? 'w-[375px]' : 'w-full'
                }`}
              >
                <iframe
                  key={previewKey}
                  ref={iframeRef}
                  srcDoc={liveDoc}
                  title="Live Preview"
                  sandbox="allow-scripts allow-modals allow-same-origin"
                  className="w-full h-full border-0 bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {/* VIEW 3: Console Output View */}
        {activeTab === 'console' && (
          <div className="flex flex-col w-full h-full bg-[#13151e] font-mono text-xs overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 border-b border-white/10 bg-[#161824] text-slate-400">
              <span className="flex items-center gap-2 text-[11px] uppercase tracking-wider font-semibold text-slate-300">
                <Terminal className="size-3.5 text-indigo-400" />
                <span>Console Logs ({consoleLogs.length})</span>
              </span>

              {consoleLogs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConsoleLogs([])}
                  className="text-[11px] text-slate-400 hover:text-white px-2 py-0.5 rounded hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex-1 p-3 overflow-y-auto code-scroll space-y-1.5 select-text">
              {consoleLogs.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-slate-500 py-12">
                  <Terminal className="size-8 opacity-40 mb-2" />
                  <p>No console messages emitted yet.</p>
                  <p className="text-[11px] text-slate-600 mt-1">Logs from `console.log` and errors will appear here.</p>
                </div>
              ) : (
                consoleLogs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`flex items-start gap-2 p-1.5 rounded-lg border ${
                      entry.level === 'error'
                        ? 'bg-rose-950/20 border-rose-900/40 text-rose-300'
                        : entry.level === 'warn'
                        ? 'bg-amber-950/20 border-amber-900/40 text-amber-300'
                        : 'bg-slate-900/40 border-white/5 text-slate-200'
                    }`}
                  >
                    <span className="text-[10px] text-slate-500 shrink-0">{entry.timestamp}</span>
                    <span
                      className={`text-[10px] uppercase font-bold shrink-0 ${
                        entry.level === 'error' ? 'text-rose-400' : entry.level === 'warn' ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      [{entry.level}]
                    </span>
                    <span className="flex-1 break-all whitespace-pre-wrap">{entry.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Builds clean live document HTML with console capture and responsive typography
 */
function buildLiveDoc(code: string, lang: string): string {
  const isCss = lang === 'css';
  const isJs = lang === 'javascript' || lang === 'js' || lang === 'typescript' || lang === 'ts';

  let htmlContent = code;
  let cssContent = '';
  let jsContent = '';

  if (isCss) {
    cssContent = code;
    htmlContent = `
<div class="demo-card">
  <h1>✨ CSS Live Sandbox</h1>
  <p>Modify the CSS rules in the editor and click Run to see instantaneous updates!</p>
  <button class="demo-btn">Interactive Button</button>
  <div class="demo-badge">Live Component</div>
</div>
`;
  } else if (isJs) {
    jsContent = code;
    htmlContent = `<div id="app"></div>`;
  }

  const isFullDoc = /<!doctype html|<html|<body/i.test(htmlContent);

  const consoleInterceptor = `
<script>
(function() {
  const origLog = console.log;
  const origError = console.error;
  const origWarn = console.warn;
  function forward(level, args) {
    try {
      const msg = Array.from(args).map(a => {
        if (typeof a === 'object') {
          try { return JSON.stringify(a, null, 2); } catch(e) { return String(a); }
        }
        return String(a);
      }).join(' ');
      window.parent.postMessage({ type: 'PREVIEW_CONSOLE', level: level, message: msg }, '*');
    } catch(err) {}
  }
  console.log = function(...args) { origLog.apply(console, args); forward('log', args); };
  console.error = function(...args) { origError.apply(console, args); forward('error', args); };
  console.warn = function(...args) { origWarn.apply(console, args); forward('warn', args); };
  window.onerror = function(msg, url, line) { forward('error', [msg + ' (line ' + line + ')']); };
})();
</script>
`;

  if (isFullDoc) {
    if (htmlContent.includes('<head>')) {
      return htmlContent.replace('<head>', '<head>' + consoleInterceptor);
    }
    return consoleInterceptor + htmlContent;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Live Preview</title>
  ${consoleInterceptor}
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      padding: 1.5rem;
      margin: 0;
      color: #0f172a;
      background: #ffffff;
      min-height: 100vh;
      line-height: 1.5;
    }
    .demo-card {
      max-width: 480px;
      margin: 2rem auto;
      padding: 2rem;
      border-radius: 1.25rem;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      box-shadow: 0 10px 25px -5px rgba(0,0,0,0.08);
      text-align: center;
    }
    .demo-card h1 { margin-top: 0; color: #4338ca; font-size: 1.5rem; }
    .demo-card p { color: #64748b; font-size: 0.875rem; margin-bottom: 1.5rem; }
    .demo-btn {
      background: #4f46e5;
      color: white;
      border: none;
      padding: 0.65rem 1.25rem;
      border-radius: 0.75rem;
      font-weight: 600;
      font-size: 0.875rem;
      cursor: pointer;
      transition: background 0.2s;
    }
    .demo-btn:hover { background: #4338ca; }
    .demo-badge {
      display: inline-block;
      margin-top: 1rem;
      padding: 0.25rem 0.75rem;
      border-radius: 9999px;
      background: #e0e7ff;
      color: #3730a3;
      font-size: 0.75rem;
      font-weight: 600;
    }
    ${cssContent}
  </style>
</head>
<body>
${htmlContent}
<script>
try {
  ${jsContent}
} catch(err) {
  console.error(err.message || String(err));
}
</script>
</body>
</html>`;
}

export default SandpackPlayground;
