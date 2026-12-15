import React, { useState, useRef } from 'react';
import {
  Terminal as TerminalIcon,
  AlertTriangle,
  FileText,
  Bug,
  Radio,
  Database,
  MessageSquare,
  Plus,
  Trash2,
  Maximize2,
  Minimize2,
  X,
  ChevronDown,
  Columns,
  MoreHorizontal,
  ExternalLink,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { RealPtyTerminal, RealPtyTerminalHandle } from './RealPtyTerminal';
import { RealTerminal, RealTerminalHandle, TerminalExecutionStats } from './RealTerminal';

interface VSCodeTerminalPanelProps {
  onClose?: () => void;
  onMaximizeToggle?: () => void;
  isMaximized?: boolean;
  onDebugWithAI?: (errorText: string) => void;
  stats?: TerminalExecutionStats | null;
  lastErrorText?: string;
  problemsCount?: number;
  outputTerminalRef?: React.RefObject<RealTerminalHandle | null>;
  folder?: string;
}

export const VSCodeTerminalPanel: React.FC<VSCodeTerminalPanelProps> = ({
  onClose,
  onMaximizeToggle,
  isMaximized = false,
  onDebugWithAI,
  stats,
  lastErrorText,
  problemsCount = 0,
  outputTerminalRef,
  folder = 'my-project',
}) => {
  type TabKey = 'problems' | 'output' | 'debug' | 'terminal' | 'ports' | 'query' | 'comments';
  const [activeTab, setActiveTab] = useState<TabKey>('terminal');
  const [selectedShell, setSelectedShell] = useState<string>('powershell.exe');
  const [isShellDropdownOpen, setIsShellDropdownOpen] = useState(false);
  const [terminalSessions, setTerminalSessions] = useState<Array<{ id: string; shell: string; title: string }>>([
    { id: 'sess_1', shell: 'powershell.exe', title: 'powershell' },
  ]);
  const [activeSessionId, setActiveSessionId] = useState<string>('sess_1');

  const ptyTerminalRef = useRef<RealPtyTerminalHandle>(null);

  const handleAddNewTerminal = (shellName: string = 'powershell.exe') => {
    const id = `sess_${Date.now()}`;
    const title = shellName.includes('cmd') ? 'cmd' : 'powershell';
    setTerminalSessions((prev) => [...prev, { id, shell: shellName, title }]);
    setActiveSessionId(id);
    setIsShellDropdownOpen(false);
  };

  const handleKillTerminal = () => {
    if (terminalSessions.length <= 1) {
      ptyTerminalRef.current?.clear();
      ptyTerminalRef.current?.restart();
      return;
    }
    const filtered = terminalSessions.filter((s) => s.id !== activeSessionId);
    setTerminalSessions(filtered);
    setActiveSessionId(filtered[0].id);
  };

  return (
    <div className="flex flex-col w-full h-full bg-[#181818] border-t border-[#2d2d2d] text-slate-300 font-sans select-none overflow-hidden">
      {/* Top VS Code Tab & Actions Bar */}
      <div className="flex items-center justify-between px-3 py-1 bg-[#1e1e1e] border-b border-[#2d2d2d] text-xs h-9">
        {/* Left Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
          {/* Problems */}
          <button
            onClick={() => setActiveTab('problems')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
              activeTab === 'problems'
                ? 'text-white font-medium bg-[#2d2d2d]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#252526]'
            }`}
          >
            <span>Problems</span>
            {problemsCount > 0 && (
              <span className="px-1.5 py-0.2 bg-amber-500/20 text-amber-400 rounded-full text-[10px] font-mono">
                {problemsCount}
              </span>
            )}
          </button>

          {/* Output */}
          <button
            onClick={() => setActiveTab('output')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
              activeTab === 'output'
                ? 'text-white font-medium bg-[#2d2d2d]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#252526]'
            }`}
          >
            <span>Output</span>
            {stats && (
              <span className={`size-1.5 rounded-full ${stats.exitCode === 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            )}
          </button>

          {/* Debug Console */}
          <button
            onClick={() => setActiveTab('debug')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
              activeTab === 'debug'
                ? 'text-white font-medium bg-[#2d2d2d]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#252526]'
            }`}
          >
            <span>Debug Console</span>
          </button>

          {/* Terminal (Active by Default) */}
          <button
            onClick={() => setActiveTab('terminal')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
              activeTab === 'terminal'
                ? 'text-white font-medium bg-[#2d2d2d] border-b-2 border-purple-500'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#252526]'
            }`}
          >
            <span>Terminal</span>
            <span className="size-1.5 rounded-full bg-purple-400 animate-pulse" />
          </button>

          {/* Ports */}
          <button
            onClick={() => setActiveTab('ports')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
              activeTab === 'ports'
                ? 'text-white font-medium bg-[#2d2d2d]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#252526]'
            }`}
          >
            <span>Ports</span>
            <span className="size-1.5 rounded-full bg-emerald-500" />
          </button>

          {/* Query Results */}
          <button
            onClick={() => setActiveTab('query')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
              activeTab === 'query'
                ? 'text-white font-medium bg-[#2d2d2d]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#252526]'
            }`}
          >
            <span>Query Results</span>
          </button>

          {/* Comments */}
          <button
            onClick={() => setActiveTab('comments')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs transition-colors ${
              activeTab === 'comments'
                ? 'text-white font-medium bg-[#2d2d2d]'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#252526]'
            }`}
          >
            <span>Comments</span>
          </button>
        </div>

        {/* Right Action Icons & Shell Selector */}
        <div className="flex items-center gap-1.5 text-slate-400">
          {activeTab === 'terminal' && (
            <>
              {/* Shell Selector Dropdown */}
              <div className="relative">
                <button
                  onClick={() => setIsShellDropdownOpen(!isShellDropdownOpen)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded hover:bg-[#2d2d2d] hover:text-white text-xs font-mono transition-colors"
                >
                  <TerminalIcon className="size-3.5 text-purple-400" />
                  <span>{terminalSessions.find((s) => s.id === activeSessionId)?.title || 'powershell'}</span>
                  <ChevronDown className="size-3 text-slate-500" />
                </button>

                {isShellDropdownOpen && (
                  <div className="absolute right-0 bottom-full mb-1 w-44 rounded-md bg-[#252526] border border-[#3c3c3c] shadow-xl py-1 z-30 font-sans text-xs">
                    <button
                      onClick={() => handleAddNewTerminal('powershell.exe')}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#37373d] flex items-center gap-2 text-slate-200"
                    >
                      <TerminalIcon className="size-3.5 text-purple-400" />
                      <span>PowerShell (Default)</span>
                    </button>
                    <button
                      onClick={() => handleAddNewTerminal('cmd.exe')}
                      className="w-full text-left px-3 py-1.5 hover:bg-[#37373d] flex items-center gap-2 text-slate-200"
                    >
                      <TerminalIcon className="size-3.5 text-amber-400" />
                      <span>Command Prompt (CMD)</span>
                    </button>
                  </div>
                )}
              </div>

              {/* + New Terminal Session */}
              <button
                onClick={() => handleAddNewTerminal('powershell.exe')}
                title="New Terminal (PowerShell)"
                className="p-1 hover:text-white hover:bg-[#2d2d2d] rounded transition-colors"
              >
                <Plus className="size-3.5" />
              </button>

              {/* Split Terminal */}
              <button
                onClick={() => ptyTerminalRef.current?.restart()}
                title="Restart Terminal"
                className="p-1 hover:text-white hover:bg-[#2d2d2d] rounded transition-colors"
              >
                <RefreshCw className="size-3.5" />
              </button>

              {/* Trash (Kill / Clear) */}
              <button
                onClick={handleKillTerminal}
                title="Kill / Clear Terminal"
                className="p-1 hover:text-rose-400 hover:bg-[#2d2d2d] rounded transition-colors"
              >
                <Trash2 className="size-3.5" />
              </button>

              {/* Divider */}
              <span className="w-px h-3.5 bg-[#3c3c3c] mx-0.5" />
            </>
          )}

          {/* Maximize Toggle */}
          <button
            onClick={onMaximizeToggle}
            title={isMaximized ? 'Restore Panel' : 'Maximize Panel'}
            className="p-1 hover:text-white hover:bg-[#2d2d2d] rounded transition-colors"
          >
            {isMaximized ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>

          {/* Close Panel */}
          {onClose && (
            <button
              onClick={onClose}
              title="Close Panel"
              className="p-1 hover:text-rose-400 hover:bg-[#2d2d2d] rounded transition-colors"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Panel Body */}
      <div className="flex-1 w-full h-full overflow-hidden bg-[#0d1117] relative">
        {/* Tab 1: Terminal (Real Windows PowerShell / CMD PTY) */}
        {activeTab === 'terminal' && (
          <div className="w-full h-full flex flex-col">
            {/* Multiple Sessions Bar if more than 1 */}
            {terminalSessions.length > 1 && (
              <div className="flex items-center gap-1 px-3 py-1 bg-[#161b22] border-b border-white/5 text-[11px] font-mono">
                {terminalSessions.map((sess, idx) => (
                  <button
                    key={sess.id}
                    onClick={() => setActiveSessionId(sess.id)}
                    className={`flex items-center gap-1.5 px-2 py-0.5 rounded transition-all ${
                      sess.id === activeSessionId
                        ? 'bg-purple-950/60 border border-purple-500/40 text-purple-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <TerminalIcon className="size-3" />
                    <span>{sess.title} #{idx + 1}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex-1 w-full h-full overflow-hidden">
              <RealPtyTerminal
                key={activeSessionId}
                ref={ptyTerminalRef}
                shell={terminalSessions.find((s) => s.id === activeSessionId)?.shell || selectedShell}
                sessionId={activeSessionId}
                folder={folder}
              />
            </div>
          </div>
        )}

        {/* Tab 2: Output (Program execution stats & Judge0 results) */}
        {activeTab === 'output' && (
          <div className="w-full h-full flex flex-col overflow-hidden">
            <RealTerminal
              ref={outputTerminalRef}
              stats={stats}
              lastErrorText={lastErrorText}
              onDebugWithAI={onDebugWithAI}
            />
          </div>
        )}

        {/* Tab 3: Problems */}
        {activeTab === 'problems' && (
          <div className="p-4 space-y-3 overflow-y-auto h-full text-xs">
            {lastErrorText ? (
              <div className="p-3 rounded-lg bg-rose-950/30 border border-rose-800/40 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-rose-400 font-semibold">
                    <AlertTriangle className="size-4" />
                    <span>Runtime / Compilation Error Detected</span>
                  </div>
                  {onDebugWithAI && (
                    <button
                      onClick={() => onDebugWithAI(lastErrorText)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-purple-600 hover:bg-purple-500 text-white font-medium text-xs transition-colors"
                    >
                      <Sparkles className="size-3.5" />
                      <span>Debug with AI</span>
                    </button>
                  )}
                </div>
                <pre className="font-mono text-slate-300 bg-black/40 p-2.5 rounded text-[11px] overflow-x-auto whitespace-pre-wrap">
                  {lastErrorText}
                </pre>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-48 text-slate-500 space-y-2">
                <AlertTriangle className="size-8 text-slate-600 stroke-[1.5]" />
                <p>No problems detected in the current workspace.</p>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Debug Console */}
        {activeTab === 'debug' && (
          <div className="p-4 space-y-3 font-mono text-xs overflow-y-auto h-full">
            <div className="text-slate-500">// Nexus Multi-Language Debug Console & AI Inspector</div>
            {stats && (
              <div className="p-3 rounded bg-[#161b22] border border-white/5 space-y-1 text-slate-300">
                <div>Status: <span className="text-purple-400 font-semibold">{stats.status || 'Ready'}</span></div>
                <div>Execution Time: <span className="text-emerald-400">{stats.time || 'N/A'}</span></div>
                <div>Memory Usage: <span className="text-blue-400">{stats.memory || 'N/A'}</span></div>
                <div>Exit Code: <span className={stats.exitCode === 0 ? 'text-emerald-400' : 'text-rose-400'}>{stats.exitCode ?? 0}</span></div>
              </div>
            )}
            {onDebugWithAI && lastErrorText && (
              <button
                onClick={() => onDebugWithAI(lastErrorText)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-sans text-xs font-medium"
              >
                <Sparkles className="size-3.5" />
                <span>Send Trace to AI Assistant for Instant Fix</span>
              </button>
            )}
          </div>
        )}

        {/* Tab 5: Ports */}
        {activeTab === 'ports' && (
          <div className="p-4 space-y-3 text-xs overflow-y-auto h-full">
            <div className="text-slate-400 font-medium">Forwarded & Listening Ports</div>
            <div className="rounded-lg border border-white/10 bg-[#161b22] overflow-hidden">
              <table className="w-full text-left font-mono">
                <thead>
                  <tr className="border-b border-white/10 bg-black/30 text-slate-400">
                    <th className="py-2 px-3">Port</th>
                    <th className="py-2 px-3">Protocol</th>
                    <th className="py-2 px-3">Process</th>
                    <th className="py-2 px-3">Local Address</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  <tr>
                    <td className="py-2.5 px-3 font-semibold text-purple-400">3000</td>
                    <td className="py-2.5 px-3 text-slate-400">HTTP / WS</td>
                    <td className="py-2.5 px-3 text-slate-300">Nexus AI Server</td>
                    <td className="py-2.5 px-3 text-emerald-400">http://localhost:3000</td>
                    <td className="py-2.5 px-3 text-right">
                      <a
                        href="http://localhost:3000"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-900/40 hover:bg-purple-800/60 text-purple-300 text-[11px] font-sans transition-colors"
                      >
                        <ExternalLink className="size-3" />
                        <span>Open in Browser</span>
                      </a>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 6: Query Results */}
        {activeTab === 'query' && (
          <div className="flex flex-col items-center justify-center h-full text-slate-500 text-xs space-y-2">
            <Database className="size-8 text-slate-600 stroke-[1.5]" />
            <p>No active database query results. Run a SQL script to view table outputs here.</p>
          </div>
        )}

        {/* Tab 7: Comments */}
        {activeTab === 'comments' && (
          <div className="flex flex-col items-center justify-center h-full text-slate-500 text-xs space-y-2">
            <MessageSquare className="size-8 text-slate-600 stroke-[1.5]" />
            <p>No inline comments on current file.</p>
          </div>
        )}
      </div>
    </div>
  );
};
