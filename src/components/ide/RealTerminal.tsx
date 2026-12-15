import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import {
  Play,
  Square,
  Trash2,
  Copy,
  Check,
  CornerDownLeft,
  Terminal as TerminalIcon,
  RefreshCw,
  Clock,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

export interface TerminalExecutionStats {
  time?: string | null;
  memory?: string | null;
  status?: string;
  exitCode?: number;
}

interface RealTerminalProps {
  onRun?: (stdin: string) => void;
  onStop?: () => void;
  onClear?: () => void;
  onDebugWithAI?: (errorMessage: string) => void;
  isRunning?: boolean;
  stats?: TerminalExecutionStats | null;
  lastErrorText?: string;
}

export interface RealTerminalHandle {
  write: (text: string) => void;
  writeln: (text: string) => void;
  clear: () => void;
  writeExecutionResult: (res: {
    stdout?: string;
    stderr?: string;
    compile_output?: string;
    exit_code?: number;
    time?: string | null;
    memory?: string | null;
    status?: string;
  }) => void;
}

export const RealTerminal = React.forwardRef<RealTerminalHandle, RealTerminalProps>(
  ({ onRun, onStop, onClear, onDebugWithAI, isRunning = false, stats, lastErrorText }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const terminalRef = useRef<Terminal | null>(null);
    const fitAddonRef = useRef<FitAddon | null>(null);
    const [stdinValue, setStdinValue] = useState('');
    const [copied, setCopied] = useState(false);
    const [activeTab, setActiveTab] = useState<'terminal' | 'stdin'>('terminal');

    // Initialize xterm.js terminal
    useEffect(() => {
      if (!containerRef.current) return;

      const term = new Terminal({
        cursorBlink: true,
        fontSize: 13,
        fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
        theme: {
          background: '#0d1117',
          foreground: '#c9d1d9',
          cursor: '#a855f7',
          cursorAccent: '#0d1117',
          selectionBackground: 'rgba(168, 85, 247, 0.3)',
          black: '#161b22',
          red: '#f85149',
          green: '#56d364',
          yellow: '#e3b341',
          blue: '#58a6ff',
          magenta: '#bc8cff',
          cyan: '#39c5cf',
          white: '#b1bac4',
          brightBlack: '#6e7681',
          brightRed: '#ff7b72',
          brightGreen: '#7ee787',
          brightYellow: '#f2cc60',
          brightBlue: '#79c0ff',
          brightMagenta: '#d2a8ff',
          brightCyan: '#56d4dd',
          brightWhite: '#f0f6fc',
        },
        convertEol: true,
        scrollback: 5000,
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);

      term.open(containerRef.current);
      fitAddon.fit();

      terminalRef.current = term;
      fitAddonRef.current = fitAddon;

      // Welcome banner
      term.writeln('\x1b[1;35m══════════════════════════════════════════════════════════════\x1b[0m');
      term.writeln('\x1b[1;36m ⚡ Nexus Code Studio - Multi-Language Execution Terminal\x1b[0m');
      term.writeln('\x1b[90m Real-time output, compiler diagnostics, and stdin support\x1b[0m');
      term.writeln('\x1b[1;35m══════════════════════════════════════════════════════════════\x1b[0m\r\n');
      term.writeln('\x1b[32mReady for execution. Press \x1b[1;37m[Run Code]\x1b[0m\x1b[32m or \x1b[1;37mCtrl+Enter\x1b[0m\x1b[32m to run.\x1b[0m\r\n');

      // Handle window resize
      const handleResize = () => {
        try {
          fitAddon.fit();
        } catch {}
      };
      window.addEventListener('resize', handleResize);

      const resizeObserver = new ResizeObserver(() => {
        try {
          fitAddon.fit();
        } catch {}
      });
      resizeObserver.observe(containerRef.current);

      return () => {
        window.removeEventListener('resize', handleResize);
        resizeObserver.disconnect();
        term.dispose();
      };
    }, []);

    // Expose methods to parent
    React.useImperativeHandle(ref, () => ({
      write: (text: string) => {
        terminalRef.current?.write(text);
      },
      writeln: (text: string) => {
        terminalRef.current?.writeln(text);
      },
      clear: () => {
        terminalRef.current?.clear();
      },
      writeExecutionResult: (res) => {
        const term = terminalRef.current;
        if (!term) return;

        term.writeln('\r\n\x1b[90m--------------------------------------------------\x1b[0m');
        term.writeln(`\x1b[1;34m[EXECUTION STARTED]\x1b[0m \x1b[90m${new Date().toLocaleTimeString()}\x1b[0m`);

        // Compilation output
        if (res.compile_output && res.compile_output.trim()) {
          term.writeln('\x1b[1;33m⚠️ [COMPILATION OUTPUT]\x1b[0m');
          const lines = res.compile_output.trim().split('\n');
          lines.forEach((l) => term.writeln(`\x1b[33m${l}\x1b[0m`));
        }

        // Standard output
        if (res.stdout && res.stdout.length > 0) {
          term.writeln('\x1b[1;32m✓ [STDOUT]\x1b[0m');
          term.write(res.stdout);
          if (!res.stdout.endsWith('\n')) term.writeln('');
        }

        // Standard error
        if (res.stderr && res.stderr.length > 0) {
          term.writeln('\x1b[1;31m✗ [STDERR / RUNTIME ERROR]\x1b[0m');
          const errLines = res.stderr.trim().split('\n');
          errLines.forEach((l) => term.writeln(`\x1b[31m${l}\x1b[0m`));
        }

        // Exit status
        const isSuccess = res.exit_code === 0;
        const statusColor = isSuccess ? '\x1b[1;32m' : '\x1b[1;31m';
        term.writeln(
          `${statusColor}[STATUS: ${res.status || (isSuccess ? 'Accepted' : 'Failed')} (Exit Code: ${res.exit_code ?? 0})]\x1b[0m`
        );

        if (res.time || res.memory) {
          term.writeln(
            `\x1b[90mTime: ${res.time || 'N/A'} | Memory: ${res.memory || 'N/A'}\x1b[0m`
          );
        }
        term.writeln('\x1b[90m--------------------------------------------------\x1b[0m\r\n');
      },
    }));

    const handleClear = () => {
      terminalRef.current?.clear();
      onClear?.();
    };

    const handleCopy = async () => {
      // In xterm, copy selection or all visible buffer
      try {
        const term = terminalRef.current;
        if (!term) return;
        const buffer = term.buffer.active;
        let text = '';
        for (let i = 0; i < buffer.length; i++) {
          const line = buffer.getLine(i);
          if (line) text += line.translateToString(true) + '\n';
        }
        await navigator.clipboard.writeText(text.trim());
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {}
    };

    const handleSendStdin = () => {
      if (!stdinValue) return;
      terminalRef.current?.writeln(`\x1b[36m> [STDIN INPUT]: ${stdinValue}\x1b[0m`);
      onRun?.(stdinValue);
    };

    return (
      <div className="flex flex-col h-full bg-[#0d1117] border-t border-slate-800 text-xs overflow-hidden select-none">
        {/* Terminal Header Toolbar */}
        <div className="flex items-center justify-between px-3 py-1.5 bg-[#161b22] border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('terminal')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                activeTab === 'terminal'
                  ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <TerminalIcon className="size-3.5" />
              <span>Terminal Output</span>
            </button>

            <button
              onClick={() => setActiveTab('stdin')}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                activeTab === 'stdin'
                  ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CornerDownLeft className="size-3.5" />
              <span>Standard Input (stdin)</span>
              {stdinValue.trim().length > 0 && (
                <span className="size-1.5 rounded-full bg-purple-400" />
              )}
            </button>
          </div>

          {/* Stats & Actions */}
          <div className="flex items-center gap-2">
            {stats && (
              <div className="hidden sm:flex items-center gap-2.5 text-[11px] text-slate-400 border-r border-slate-800 pr-2">
                {stats.status && (
                  <span
                    className={`flex items-center gap-1 font-semibold ${
                      stats.exitCode === 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {stats.exitCode === 0 ? (
                      <CheckCircle2 className="size-3" />
                    ) : (
                      <AlertCircle className="size-3" />
                    )}
                    {stats.status}
                  </span>
                )}
                {stats.time && (
                  <span className="flex items-center gap-1">
                    <Clock className="size-3 text-slate-500" />
                    {stats.time}
                  </span>
                )}
                {stats.memory && (
                  <span className="flex items-center gap-1">
                    <Cpu className="size-3 text-slate-500" />
                    {stats.memory}
                  </span>
                )}
              </div>
            )}

            {lastErrorText && onDebugWithAI && (
              <button
                onClick={() => onDebugWithAI(lastErrorText)}
                className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-purple-600/30 text-purple-200 border border-purple-500/50 hover:bg-purple-600/40 text-[11px] font-semibold transition-all cursor-pointer shadow-sm shadow-purple-600/20"
                title="Send error to AI Assistant to diagnose and provide fix"
              >
                <Sparkles className="size-3 text-purple-300" />
                <span>Debug with AI</span>
              </button>
            )}

            <button
              onClick={handleCopy}
              className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              title="Copy terminal buffer"
            >
              {copied ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
            </button>

            <button
              onClick={handleClear}
              className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              title="Clear terminal"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Tab 1: Interactive xterm.js Terminal */}
        <div
          className={`flex-1 relative p-1 overflow-hidden ${
            activeTab === 'terminal' ? 'block' : 'hidden'
          }`}
        >
          <div ref={containerRef} className="w-full h-full" />
        </div>

        {/* Tab 2: Standard Input (stdin) editor */}
        <div
          className={`flex-1 flex flex-col p-3 bg-[#0d1117] ${
            activeTab === 'stdin' ? 'flex' : 'hidden'
          }`}
        >
          <div className="text-slate-400 text-xs mb-2 flex items-center justify-between">
            <span>Provide custom standard input for programs reading from stdin:</span>
            <button
              onClick={handleSendStdin}
              disabled={isRunning}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-purple-600 text-white hover:bg-purple-500 disabled:opacity-50 text-[11px] font-semibold cursor-pointer"
            >
              <Play className="size-3" />
              <span>Run with this Stdin</span>
            </button>
          </div>
          <textarea
            value={stdinValue}
            onChange={(e) => setStdinValue(e.target.value)}
            placeholder="Type input data here (each line will be fed to stdin)..."
            className="flex-1 w-full bg-[#161b22] border border-slate-800 rounded-lg p-3 text-slate-200 font-mono text-xs focus:outline-none focus:border-purple-500 resize-none"
          />
        </div>
      </div>
    );
  }
);

RealTerminal.displayName = 'RealTerminal';

