import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Send,
  Play,
  RotateCcw,
  Check,
  Copy,
  Code2,
  FileCode,
  Layers,
  ArrowRight,
  ExternalLink,
  Bot,
  User,
  X,
  RefreshCw,
  Paperclip,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { useChatRuntime } from '@assistant-ui/ai-sdk';
import {
  useChatAttachments,
  ComposerAttachmentsList,
  ComposerAddAttachmentButton,
  ChatAttachmentItem,
} from '../assistant-ui/elements/attachment';
import { ProjectFile } from './OnlineIDEWorkbench';
import { DynamicFileTree } from '@/components/ai-elements/file-tree';

/* ─── Inline Markdown Renderer for AI messages ─── */
const parseInlineText = (text: string): React.ReactNode[] => {
  const clean = text
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const regex = /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*.*?\*\*|`.*?`)/g;
  return clean.split(regex).map((chunk, i) => {
    const linkMatch = chunk.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (linkMatch) {
      return (
        <a key={i} href={linkMatch[2]} target="_blank" rel="noopener noreferrer"
           className="inline-flex items-center gap-0.5 text-purple-400 hover:text-purple-300 underline underline-offset-2 decoration-purple-500/50 text-[11px]">
          <span>{linkMatch[1]}</span>
          <ExternalLink className="inline size-2.5 opacity-70" />
        </a>
      );
    }
    if (chunk.startsWith('**') && chunk.endsWith('**'))
      return <strong key={i} className="font-semibold text-white">{chunk.slice(2, -2)}</strong>;
    if (chunk.startsWith('`') && chunk.endsWith('`'))
      return <code key={i} className="rounded bg-[#0d1117] px-1 py-0.5 text-[10px] font-mono text-emerald-300 border border-slate-700/60">{chunk.slice(1, -1)}</code>;
    return <span key={i}>{chunk}</span>;
  });
};

const renderMarkdownContent = (content: string): React.ReactNode => {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5">
      {lines.map((line, idx) => {
        const t = line.trim();
        if (!t) return <div key={idx} className="h-1" />;
        if (t.startsWith('### '))
          return <h4 key={idx} className="text-[11px] font-bold text-white pt-1.5 pb-0.5">{parseInlineText(t.slice(4))}</h4>;
        if (t.startsWith('## '))
          return <h3 key={idx} className="text-xs font-bold text-white pt-2 pb-0.5 border-b border-slate-700/50">{parseInlineText(t.slice(3))}</h3>;
        if (t.startsWith('# '))
          return <h2 key={idx} className="text-sm font-black text-white pt-2 pb-1">{parseInlineText(t.slice(2))}</h2>;
        if (t.startsWith('> '))
          return <blockquote key={idx} className="border-l-2 border-purple-500/50 bg-purple-950/20 px-2 py-1 rounded-r text-slate-300 italic text-[11px]">{parseInlineText(t.slice(2))}</blockquote>;
        if (t.startsWith('- ') || t.startsWith('* '))
          return <div key={idx} className="flex items-start gap-1.5 text-slate-300 pl-1 text-[11px] leading-relaxed"><span className="text-purple-400 font-bold select-none mt-0.5 text-[8px]">●</span><span>{parseInlineText(t.replace(/^[-*]\s+/, ''))}</span></div>;
        const numMatch = t.match(/^(\d+)\.\s+(.*)/);
        if (numMatch)
          return <div key={idx} className="flex items-start gap-1.5 text-slate-300 pl-1 text-[11px] leading-relaxed"><span className="font-mono text-[9px] font-semibold text-purple-400 bg-purple-950/60 px-1 py-0.5 rounded">{numMatch[1]}</span><span>{parseInlineText(numMatch[2])}</span></div>;
        if (t.startsWith('---') || t.startsWith('***'))
          return <hr key={idx} className="border-slate-700/50 my-1" />;
        return <p key={idx} className="text-slate-300 leading-relaxed text-[11px]">{parseInlineText(line)}</p>;
      })}
    </div>
  );
};

interface AICodeStudioChatProps {
  onApplyApp: (files: ProjectFile[], shouldRun?: boolean) => void;
  currentLanguage: string;
  currentFiles: ProjectFile[];
  onClose?: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  files?: ProjectFile[];
  attachments?: ChatAttachmentItem[];
  applied?: boolean;
  timestamp: string;
}

const STARTER_PROMPTS = [
  { label: '🎮 Retro Snake Game', prompt: 'Build a complete playable Retro Snake game with score tracking and smooth keyboard controls in HTML/CSS/JS' },
  { label: '🌤️ Weather Forecast App', prompt: 'Create a modern, animated Weather Forecast dashboard with realistic mock data, search, and 5-day forecast in HTML/CSS/JS' },
  { label: '🕹️ Guess Number Game (Python)', prompt: 'Write a full interactive Guess the Number game in Python with difficulty levels, hints, and score system' },
  { label: '📝 Kanban Task Board', prompt: 'Build a responsive Kanban Task Board with drag-and-drop or columns (To Do, In Progress, Done) and local storage' },
  { label: '🧮 Modern Calculator', prompt: 'Create a sleek scientific calculator app with history log and keyboard support' },
];

export const AICodeStudioChat: React.FC<AICodeStudioChatProps> = ({
  onApplyApp,
  currentLanguage,
  currentFiles,
  onClose,
}) => {
  // useChatRuntime available for future assistant-ui integration
  // const runtime = useChatRuntime();
  const { attachments, addFiles, removeAttachment, clearAttachments } = useChatAttachments();
  const [isDragging, setIsDragging] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        '👋 **Hello! I am your Code Studio AI Copilot & App Generator.**\n\nTell me what application, game, tool, or script you want to build. You can also attach documents, code files, or design mockups/screenshots, and I will write complete, bug-free code that you can load into your workspace and run with 1 click!',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, attachments]);

  const lastPasteTimeRef = useRef(0);

  // Clipboard paste handler for files / images (Ctrl + V)
  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement | HTMLDivElement> | ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const clipboardData =
        (e as React.ClipboardEvent).clipboardData || (e as ClipboardEvent).clipboardData;
      if (!clipboardData) return;

      const filesToAdd: File[] = [];

      // 1. Check clipboardData.files
      if (clipboardData.files && clipboardData.files.length > 0) {
        for (let i = 0; i < clipboardData.files.length; i++) {
          const file = clipboardData.files[i];
          if (file) filesToAdd.push(file);
        }
      }

      // 2. Check clipboardData.items (screenshots, image clipboard)
      if (filesToAdd.length === 0 && clipboardData.items) {
        for (let i = 0; i < clipboardData.items.length; i++) {
          const item = clipboardData.items[i];
          if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file) filesToAdd.push(file);
          }
        }
      }

      if (filesToAdd.length > 0) {
        // Prevent duplicate processing from rapid events / bubbling
        const now = Date.now();
        if (now - lastPasteTimeRef.current < 400) {
          e.preventDefault();
          return;
        }
        lastPasteTimeRef.current = now;

        e.preventDefault();
        if ("stopPropagation" in e) {
          e.stopPropagation();
        }
        addFiles(filesToAdd);
        textareaRef.current?.focus();
      }
    },
    [addFiles]
  );

  // Global window paste listener for Code Studio Chat
  useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        activeEl !== textareaRef.current &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable)
      ) {
        const hasFiles =
          (e.clipboardData?.files && e.clipboardData.files.length > 0) ||
          Array.from(e.clipboardData?.items || []).some((item) => item.kind === 'file');
        if (!hasFiles) return;
      }

      handlePaste(e);
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [handlePaste]);

  const handleSendMessage = async (textToSend?: string) => {
    const prompt = (textToSend || inputValue).trim();
    if ((!prompt && attachments.length === 0) || isLoading) return;

    const currentAttachments = [...attachments];
    const displayContent = prompt || `Analyze attached file(s): ${currentAttachments.map(a => a.name).join(', ')}`;

    const userMessage: ChatMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: displayContent,
      attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    clearAttachments();
    setIsLoading(true);

    try {
      const historyPayload = messages
        .filter((m) => m.id !== 'welcome')
        .map((m) => ({ role: m.role, content: m.content }));

      const response = await fetch('/api/ide/generate-app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: displayContent,
          language: currentLanguage,
          currentFiles: currentFiles.map((f) => ({ name: f.name, content: f.content })),
          history: historyPayload,
          attachedFiles: currentAttachments.map((a) => ({
            name: a.name,
            size: a.size,
            type: a.type,
            isImage: a.isImage,
            dataUrl: a.dataUrl,
            textContent: a.textContent,
          })),
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Generation failed (HTTP ${response.status})`);
      }

      const data = await response.json();

      const aiMessage: ChatMessage = {
        id: `ai_${Date.now()}`,
        role: 'assistant',
        content: data.message || 'Application generated successfully.',
        files: Array.isArray(data.files) && data.files.length > 0 ? data.files : undefined,
        applied: false,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setMessages((prev) => [...prev, aiMessage]);
    } catch (err: any) {
      const errorMessage: ChatMessage = {
        id: `err_${Date.now()}`,
        role: 'assistant',
        content: `❌ **Error generating application:** ${err.message}\n\nPlease try again or refine your prompt.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
      setTimeout(() => textareaRef.current?.focus(), 100);
    }
  };

  const handleApply = (msgId: string, files: ProjectFile[]) => {
    onApplyApp(files, true);
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, applied: true } : m))
    );
  };

  const handleCopyCode = async (code: string, id: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#161b22] text-slate-200 select-none overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800 bg-[#161b22] shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-1 rounded-lg bg-purple-600/20 text-purple-400 border border-purple-500/30">
            <Sparkles className="size-4 animate-pulse" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>Code Studio AI</span>
              <span className="px-1.5 py-0.2 rounded-full bg-purple-500/20 text-purple-300 text-[9px] font-mono border border-purple-500/30">
                App Builder
              </span>
            </h3>
            <p className="text-[10px] text-slate-400">Generate real, working apps from prompts</p>
          </div>
        </div>

        {onClose && (
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Close AI Assistant"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3.5 select-text">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              {/* Message Bubble Header */}
              <div className="flex items-center gap-1.5 mb-1 text-[10px] text-slate-500 px-1">
                {isUser ? (
                  <>
                    <span>You</span>
                    <span>•</span>
                    <span>{msg.timestamp}</span>
                  </>
                ) : (
                  <>
                    <Bot className="size-3 text-purple-400" />
                    <span className="text-purple-300 font-semibold">Nexus AI</span>
                    <span>•</span>
                    <span>{msg.timestamp}</span>
                  </>
                )}
              </div>

              {/* Message Bubble Body */}
              <div
                className={`max-w-[95%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed shadow-md ${
                  isUser
                    ? 'bg-purple-600 text-white rounded-br-none'
                    : 'bg-[#21262d] border border-slate-700/70 text-slate-200 rounded-bl-none'
                }`}
              >
                {/* User Message Attachments */}
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="mb-2">
                    <ComposerAttachmentsList attachments={msg.attachments} />
                  </div>
                )}

                {/* Content formatting with markdown */}
                <div className="font-sans">
                  {isUser ? (
                    <p className="text-xs leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  ) : (
                    renderMarkdownContent(msg.content)
                  )}
                </div>

                {/* If AI generated project files, show Interactive Apply Card with FileTree */}
                {msg.files && msg.files.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-slate-700/80 space-y-2 select-none">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-purple-300">
                      <div className="flex items-center gap-1.5">
                        <Code2 className="size-3.5 text-purple-400" />
                        <span>Generated Application Tree ({msg.files.length} files)</span>
                      </div>
                    </div>

                    {/* Hierarchical File Tree */}
                    <div className="rounded-xl border border-slate-800 bg-[#0d1117] p-2 overflow-hidden shadow-inner max-h-60 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-700">
                      <DynamicFileTree
                        files={msg.files}
                        className="py-0.5"
                      />
                    </div>

                    {/* One-Click Apply Button */}
                    <button
                      onClick={() => handleApply(msg.id, msg.files!)}
                      className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-all shadow-md cursor-pointer ${
                        msg.applied
                          ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
                          : 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-purple-600/30 active:scale-95'
                      }`}
                    >
                      {msg.applied ? (
                        <>
                          <Check className="size-3.5" />
                          <span>Applied to Project & Running!</span>
                        </>
                      ) : (
                        <>
                          <Play className="size-3.5 fill-current" />
                          <span>Load & Run Application in Workspace 🚀</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* Loading Spinner */}
        {isLoading && (
          <div className="flex items-start gap-2">
            <div className="size-6 rounded-full bg-purple-600/20 border border-purple-500/40 flex items-center justify-center shrink-0">
              <Sparkles className="size-3 text-purple-400 animate-spin" />
            </div>
            <div className="p-3 rounded-xl bg-[#21262d] border border-slate-700/60 text-xs text-purple-300 flex items-center gap-2">
              <RefreshCw className="size-3.5 animate-spin text-purple-400" />
              <span>Generating real application code...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Starter Prompts Pills */}
      {messages.length <= 2 && (
        <div className="px-3 py-1.5 border-t border-slate-800/80 bg-[#161b22] shrink-0">
          <div className="text-[10px] text-slate-400 font-semibold mb-1">Quick Ideas:</div>
          <div className="flex flex-wrap gap-1">
            {STARTER_PROMPTS.map((item, idx) => (
              <button
                key={idx}
                onClick={() => handleSendMessage(item.prompt)}
                className="px-2 py-1 rounded bg-[#21262d] hover:bg-purple-900/30 text-[10.5px] text-slate-300 hover:text-purple-200 border border-slate-700/70 hover:border-purple-500/50 transition-all text-left cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input Area */}
      <div className="p-2.5 border-t border-slate-800 bg-[#0d1117] shrink-0">
        {/* Active Composer Attachments */}
        {attachments.length > 0 && (
          <div className="mb-2 p-2 rounded-xl border border-purple-500/30 bg-[#161b22]">
            <div className="text-[10px] text-purple-300 font-semibold mb-1 flex items-center justify-between">
              <span>Attached Documents & Images ({attachments.length})</span>
              <span className="text-slate-500 text-[9px]">Will be analyzed by AI</span>
            </div>
            <ComposerAttachmentsList
              attachments={attachments}
              onRemove={removeAttachment}
            />
          </div>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              addFiles(e.dataTransfer.files);
            }
          }}
          className={`relative flex items-end gap-1.5 bg-[#161b22] border rounded-xl p-2 transition-all ${
            isDragging
              ? 'border-purple-400 bg-purple-950/30 ring-2 ring-purple-500/40'
              : 'border-slate-700 focus-within:border-purple-500'
          }`}
        >
          {isDragging && (
            <div className="absolute inset-0 bg-purple-950/80 backdrop-blur-xs rounded-xl flex items-center justify-center text-xs text-purple-200 font-medium z-20 pointer-events-none">
              📁 Drop files or images here to attach
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
            placeholder={
              attachments.length > 0
                ? "Describe what to build with these attached files..."
                : "Ask AI to build any app, game, or attach files..."
            }
            rows={2}
            className="flex-1 bg-transparent text-xs text-white resize-none focus:outline-none placeholder:text-slate-500 leading-relaxed"
          />

          <div className="flex items-center gap-1 shrink-0 pb-0.5">
            <ComposerAddAttachmentButton
              onFilesSelected={addFiles}
              label=""
              className="p-1.5 text-slate-400 hover:text-purple-300 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
            />

            <button
              onClick={() => handleSendMessage()}
              disabled={(!inputValue.trim() && attachments.length === 0) || isLoading}
              className="p-2 rounded-lg bg-purple-600 hover:bg-purple-500 active:scale-95 text-white transition-all disabled:opacity-40 cursor-pointer shadow-md shadow-purple-600/30 shrink-0"
              title="Send prompt to AI"
            >
              <Send className="size-3.5" />
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between text-[10px] text-slate-500 px-1 mt-1">
          <span>Attach docs, code, or images • Press Enter</span>
          <span>Powered by Groq LLM</span>
        </div>
      </div>
    </div>
  );
};

