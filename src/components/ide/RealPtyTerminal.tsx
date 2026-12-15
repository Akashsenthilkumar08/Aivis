import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

interface RealPtyTerminalProps {
  shell?: string;
  sessionId?: string;
  folder?: string;
  onStatusChange?: (status: 'connecting' | 'connected' | 'disconnected') => void;
}

export interface RealPtyTerminalHandle {
  sendInput: (data: string) => void;
  clear: () => void;
  restart: () => void;
  fit: () => void;
}

export const RealPtyTerminal = React.forwardRef<RealPtyTerminalHandle, RealPtyTerminalProps>(
  ({ shell = 'powershell.exe', sessionId = 'default', folder = 'my-project', onStatusChange }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const terminalRef = useRef<Terminal | null>(null);
    const fitAddonRef = useRef<FitAddon | null>(null);
    const wsRef = useRef<WebSocket | null>(null);
    const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');

    const connectWebSocket = useCallback(() => {
      if (!terminalRef.current) return;
      const term = terminalRef.current;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/terminal?shell=${encodeURIComponent(shell)}&sessionId=${encodeURIComponent(sessionId)}&folder=${encodeURIComponent(folder)}`;

      setConnectionStatus('connecting');
      onStatusChange?.('connecting');

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionStatus('connected');
        onStatusChange?.('connected');
        // Fit and send initial size
        if (fitAddonRef.current && terminalRef.current) {
          fitAddonRef.current.fit();
          ws.send(JSON.stringify({
            type: 'resize',
            cols: terminalRef.current.cols,
            rows: terminalRef.current.rows,
          }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'data') {
            term.write(msg.data);
          } else if (msg.type === 'exit') {
            term.writeln(`\r\n\x1b[33m[Process exited with code ${msg.code}]\x1b[0m\r\n`);
            setConnectionStatus('disconnected');
            onStatusChange?.('disconnected');
          }
        } catch {
          term.write(event.data);
        }
      };

      ws.onerror = () => {
        term.writeln('\r\n\x1b[31m[WebSocket connection error]\x1b[0m\r\n');
        setConnectionStatus('disconnected');
        onStatusChange?.('disconnected');
      };

      ws.onclose = () => {
        setConnectionStatus('disconnected');
        onStatusChange?.('disconnected');
      };
    }, [shell, sessionId, folder, onStatusChange]);

    useEffect(() => {
      if (!containerRef.current) return;

      const term = new Terminal({
        cursorBlink: true,
        fontSize: 13,
        fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace",
        lineHeight: 1.25,
        theme: {
          background: '#0d1117',
          foreground: '#c9d1d9',
          cursor: '#a855f7',
          cursorAccent: '#0d1117',
          selectionBackground: 'rgba(168, 85, 247, 0.35)',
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
        scrollback: 10000,
        allowTransparency: true,
      });

      const fitAddon = new FitAddon();
      term.loadAddon(fitAddon);

      term.open(containerRef.current);
      fitAddon.fit();

      terminalRef.current = term;
      fitAddonRef.current = fitAddon;

      // Handle user typing -> send to WebSocket PTY
      term.onData((data) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'input', data }));
        }
      });

      // Handle terminal resize
      const handleResize = () => {
        try {
          fitAddon.fit();
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({
              type: 'resize',
              cols: term.cols,
              rows: term.rows,
            }));
          }
        } catch {}
      };

      const resizeObserver = new ResizeObserver(() => {
        handleResize();
      });
      resizeObserver.observe(containerRef.current);
      window.addEventListener('resize', handleResize);

      // Connect WebSocket
      connectWebSocket();

      return () => {
        resizeObserver.disconnect();
        window.removeEventListener('resize', handleResize);
        if (wsRef.current) {
          wsRef.current.close();
        }
        term.dispose();
      };
    }, [connectWebSocket]);

    React.useImperativeHandle(ref, () => ({
      sendInput: (data: string) => {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'input', data }));
        }
      },
      clear: () => {
        terminalRef.current?.clear();
      },
      restart: () => {
        if (wsRef.current) {
          wsRef.current.close();
        }
        terminalRef.current?.clear();
        connectWebSocket();
      },
      fit: () => {
        fitAddonRef.current?.fit();
      },
    }));

    return (
      <div className="relative w-full h-full flex flex-col bg-[#0d1117] overflow-hidden">
        {/* Terminal Canvas */}
        <div ref={containerRef} className="flex-1 w-full h-full p-2 select-text" />

        {/* Connection Indicator Pill */}
        <div className="absolute bottom-2 right-4 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-900/90 border border-slate-700/60 text-[10px] text-slate-400 pointer-events-none select-none z-10">
          <span
            className={`size-1.5 rounded-full ${
              connectionStatus === 'connected'
                ? 'bg-emerald-500 animate-pulse'
                : connectionStatus === 'connecting'
                ? 'bg-amber-500 animate-ping'
                : 'bg-rose-500'
            }`}
          />
          <span className="font-mono uppercase">{shell.replace('.exe', '')} PTY</span>
          <span>•</span>
          <span className="text-purple-400 font-mono">📁 {folder}</span>
          <span>•</span>
          <span className="capitalize">{connectionStatus}</span>
        </div>
      </div>
    );
  }
);
