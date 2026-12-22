import React, { useState, useRef, useEffect } from 'react';
import {
  Copy,
  Check,
  Bot,
  User,
  ThumbsUp,
  ThumbsDown,
  Share2,
  RotateCcw,
  MoreHorizontal,
  Pencil,
  GitBranch,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  Download,
} from 'lucide-react';
import {
  getProviderRailColor,
  inferProviderFromModel,
  type ModelInfo,
} from '../../types/models';
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from '@/components/ai-elements/reasoning';
import { ResearchTrace, SourcesRow } from './ResearchTrace';
import { ChatMessage, Agent } from '../../types/chat';
import { MarkdownContent } from './MarkdownContent';
import { SpeakButton } from '../ui/speak-button';
import { StreamingText } from '../ui/streaming-text';

interface MessageActionProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  children: React.ReactNode;
}

export const MessageAction: React.FC<MessageActionProps> = ({
  label,
  active = false,
  children,
  className = '',
  ...props
}) => {
  return (
    <div className="relative group/action inline-flex items-center">
      <button
        type="button"
        aria-label={label}
        className={`inline-flex items-center justify-center size-7 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-all cursor-pointer ${active ? 'text-indigo-400 bg-indigo-500/15' : ''
          } ${className}`}
        {...props}
      >
        {children}
      </button>
      <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 hidden group-hover/action:flex flex-col items-center z-30 opacity-0 group-hover/action:opacity-100 transition-opacity">
        <div className="rounded-md bg-slate-900 border border-slate-700/80 px-2 py-0.5 text-[11px] font-medium text-slate-200 shadow-xl whitespace-nowrap">
          {label}
        </div>
        <div className="w-1.5 h-1.5 rotate-45 bg-slate-900 border-r border-b border-slate-700/80 -mt-0.5" />
      </div>
    </div>
  );
};

interface MessageItemProps {
  message: ChatMessage;
  agent?: Agent;
  onSpeak?: (text: string, agent?: Agent) => void;
  isSpeaking?: boolean;
  onRegenerate?: (message: ChatMessage) => void;
  onShare?: (message: ChatMessage) => void;
  onEdit?: (message: ChatMessage, newText?: string) => void;
  onToggleResearchExpand?: (messageId: string, next: boolean) => void;
  onTryAnotherModel?: (message?: ChatMessage) => void;
  onRetryMessage?: (message: ChatMessage) => void;
  onShorterAnswer?: (message: ChatMessage) => void;
  onTryFallbackModel?: (message: ChatMessage, modelId: string) => void;
  onContinueMessage?: (message: ChatMessage) => void;
  onBranch?: (message: ChatMessage, targetModelId: string) => void;
  availableModels?: ModelInfo[];
  isLatestMessage?: boolean;
}

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  agent,
  onSpeak,
  isSpeaking = false,
  onRegenerate,
  onShare,
  onEdit,
  onToggleResearchExpand,
  onTryAnotherModel,
  onRetryMessage,
  onShorterAnswer,
  onTryFallbackModel,
  onContinueMessage,
  onBranch,
  availableModels = [],
  isLatestMessage = false,
}) => {
  const [countdown, setCountdown] = useState<number>(message.errorInfo?.retryAfter || 0);
  const [detailsOpen, setDetailsOpen] = useState(false);

  useEffect(() => {
    const initial = message.errorInfo?.retryAfter || 0;
    setCountdown(initial);
    if (initial <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [message.errorInfo?.retryAfter, message.id]);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [thumbsRating, setThumbsRating] = useState<'up' | 'down' | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [mobileBranchTab, setMobileBranchTab] = useState<'original' | 'branch'>('original');
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(message.content);
  const [highlightedSourceIndex, setHighlightedSourceIndex] = useState<number | null>(null);

  useEffect(() => {
    setEditText(message.content);
  }, [message.content]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    if (moreOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [moreOpen]);

  const isUser = message.role === 'user';
  const isSystem = message.role === 'system';

  // Progressive streaming text effect for AI answers
  const isFreshAssistantMessage = !isUser && !isSystem && (Date.now() - message.timestamp < 10000 || Boolean(message.isStreaming));
  const [streamIndex, setStreamIndex] = useState<number>(() => {
    return isFreshAssistantMessage ? 0 : message.content.length;
  });

  useEffect(() => {
    if (streamIndex >= message.content.length) return;

    const totalLength = message.content.length;
    // Adapt step size to content length: shorter text streams slower, longer text streams faster
    const step = Math.max(3, Math.min(25, Math.ceil(totalLength / 55)));
    const intervalTime = 25;

    const timer = setInterval(() => {
      setStreamIndex((prev) => {
        const next = prev + step;
        if (next >= totalLength) {
          clearInterval(timer);
          return totalLength;
        }
        return next;
      });
    }, intervalTime);

    return () => clearInterval(timer);
  }, [message.content, streamIndex]);

  const isStreamingNow = streamIndex < message.content.length;
  const displayedContent = isStreamingNow ? message.content.slice(0, streamIndex) : message.content;

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    if (onShare) {
      onShare(message);
      return;
    }
    try {
      await navigator.clipboard.writeText(message.content);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleCopyCode = async (code: string, id: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCodeId(id);
      setTimeout(() => setCopiedCodeId(null), 2000);
    } catch {
      // ignore
    }
  };

  const renderFormattedContent = (content: string, streaming = false) => (
    <MarkdownContent content={content} isStreaming={streaming} />
  );

  if (isSystem) {
    return (
      <div className="flex justify-center my-3">
        <div className="rounded-[var(--radius-full)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1 text-[12px] text-[var(--muted)]">
          {message.content}
        </div>
      </div>
    );
  }

  if (isUser) {
    return (
      <div className="group flex flex-col items-end w-full py-1.5">
        <div className="max-w-[80%] rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5 text-[15px] leading-[1.6] text-[var(--text)]">
          {isEditing ? (
            <div className="space-y-2 min-w-[260px]">
              <textarea
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                className="w-full min-h-[72px] p-2 rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--border-strong)] text-[var(--text)] text-[14px] focus:outline-none resize-y"
                autoFocus
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditText(message.content);
                    setIsEditing(false);
                  }}
                  className="px-2.5 py-1 rounded-[var(--radius-sm)] border border-[var(--border)] text-[12px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (editText.trim() && editText.trim() !== message.content) {
                      onEdit?.(message, editText.trim());
                    }
                    setIsEditing(false);
                  }}
                  className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-contrast)] text-[12px] font-medium hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {message.images && message.images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {message.images.map((img, idx) => (
                    <a
                      key={img.id || idx}
                      href={img.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block overflow-hidden rounded-xl border border-[var(--border)] bg-black/20 max-w-[260px] hover:border-[var(--border-strong)] transition-colors"
                      title={img.name || 'Attached image'}
                    >
                      <img
                        src={img.url}
                        alt={img.name || `Attached image ${idx + 1}`}
                        className="max-h-60 w-auto object-contain"
                      />
                    </a>
                  ))}
                </div>
              )}
              {displayedContent && (
                <div className="break-words">{renderFormattedContent(displayedContent)}</div>
              )}
            </div>
          )}
        </div>

        {!isEditing && (
          <div className="flex items-center gap-0.5 pt-1 text-[var(--muted)] opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 select-none">
            <MessageAction
              label={copiedMessage ? "Copied" : "Copy"}
              onClick={() => handleCopyText(message.content)}
            >
              {copiedMessage ? <Check className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Copy className="h-3.5 w-3.5" />}
            </MessageAction>
            <MessageAction
              label="Edit"
              onClick={() => {
                setEditText(message.content);
                setIsEditing(true);
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </MessageAction>
          </div>
        )}
      </div>
    );
  }

  const providerName = inferProviderFromModel(message.modelId, message.modelUsed);
  const providerRailColor = getProviderRailColor(providerName);
  const branch = message.branchedReply;
  const branchRailColor = branch
    ? getProviderRailColor(inferProviderFromModel(branch.modelId, branch.modelName))
    : undefined;
  const branchableModels = availableModels.filter(
    (m) => !m.noTokens && !m.noKey && m.id !== message.modelId
  );

  return (
    <div className="group flex w-full flex-col py-3">
      {/* Main assistant message body with 2px provider-colored left rail */}
      <div
        className="w-full min-w-0 space-y-2 border-l-2 pl-3.5 transition-colors duration-150"
        style={{ borderColor: providerRailColor }}
      >
        {/* Research Trace (hidden for local offline models unless sources or error exist) */}
        {message.researchTree &&
          (providerName !== 'Ollama' ||
            (message.sources && message.sources.length > 0) ||
            Boolean(message.errorInfo)) && (
            <ResearchTrace
              tree={message.researchTree}
              isLatestMessage={isLatestMessage}
              expanded={message.researchExpanded}
              onToggleExpand={(next) => onToggleResearchExpand?.(message.id, next)}
              onRunAgain={onRegenerate ? () => onRegenerate(message) : undefined}
            />
          )}

        {/* Deep Reasoning / Thought Process Box */}
        {message.thoughtProcess && (
          <Reasoning
            className="w-full"
            isStreaming={Boolean(message.isStreaming)}
            duration={message.reasoningDuration}
          >
            <ReasoningTrigger />
            <ReasoningContent>{message.thoughtProcess}</ReasoningContent>
          </Reasoning>
        )}

        {branch ? (
          <div>
            {/* Mobile tabs (< md) */}
            <div className="flex md:hidden items-center gap-1 mb-2 border-b border-[var(--border)] pb-1.5">
              <button
                type="button"
                onClick={() => setMobileBranchTab('original')}
                className={`px-2.5 py-1 rounded-[var(--radius-sm)] font-mono-code text-[12px] transition-colors cursor-pointer ${mobileBranchTab === 'original'
                  ? 'bg-[var(--surface-2)] text-[var(--text)]'
                  : 'text-[var(--muted)]'
                  }`}
              >
                {message.modelUsed || 'Original'}
              </button>
              <button
                type="button"
                onClick={() => setMobileBranchTab('branch')}
                className={`px-2.5 py-1 rounded-[var(--radius-sm)] font-mono-code text-[12px] transition-colors cursor-pointer ${mobileBranchTab === 'branch'
                  ? 'bg-[var(--surface-2)] text-[var(--text)]'
                  : 'text-[var(--muted)]'
                  }`}
              >
                {branch.modelName}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className={mobileBranchTab === 'branch' ? 'hidden md:block' : 'block'}>
                <div
                  className="break-words relative"
                  onClick={() => {
                    if (isStreamingNow) setStreamIndex(message.content.length);
                  }}
                  title={isStreamingNow ? 'Click to show full message immediately' : undefined}
                >
                  {renderFormattedContent(displayedContent, isStreamingNow || Boolean(message.isStreaming))}
                </div>
              </div>

              <div
                className={`border-l-2 pl-3.5 min-w-0 ${mobileBranchTab === 'original' ? 'hidden md:block' : 'block'
                  }`}
                style={{ borderColor: branchRailColor }}
              >
                <div className="mb-1.5 font-mono-code text-[11px] text-[var(--muted)]">
                  Branch · {branch.modelName}
                  {branch.isStreaming ? ' · streaming…' : ''}
                </div>
                {branch.error ? (
                  <div className="text-[13px] text-rose-400">{branch.error}</div>
                ) : (
                  <div className="break-words">
                    {renderFormattedContent(branch.content || (branch.isStreaming ? 'Thinking…' : ''), Boolean(branch.isStreaming))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : message.content ? (
          <div
            className="break-words relative"
            onClick={() => {
              if (isStreamingNow) setStreamIndex(message.content.length);
            }}
            title={isStreamingNow ? 'Click to show full message immediately' : undefined}
          >
            {renderFormattedContent(displayedContent, isStreamingNow || Boolean(message.isStreaming))}
          </div>
        ) : null}

        {/* Generated Image from /image command */}
        {message.generatedImage?.url && (
          <div className="my-2 max-w-[520px] overflow-hidden rounded-[12px] border border-[var(--border)] bg-[var(--surface)]">
            <img
              src={message.generatedImage.url}
              alt={message.generatedImage.prompt || 'Generated image'}
              className="w-full h-auto block object-cover"
            />
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-3 py-2 text-[12px] text-[var(--muted)]">
              <span className="truncate">{message.generatedImage.prompt}</span>
              <a
                href={message.generatedImage.url}
                download="aivis-image.png"
                className="inline-flex items-center gap-1 shrink-0 rounded-[6px] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)]"
              >
                <Download className="size-3" />
                <span>Download</span>
              </a>
            </div>
          </div>
        )}

        {/* Friendly Error Card inside Assistant Message Area */}
        {message.errorInfo && (
          <div className="my-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-[14px]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="size-4 shrink-0 text-rose-500 dark:text-rose-400 mt-0.5" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <div className="font-semibold text-[var(--text)]">
                    {message.errorInfo.title}
                  </div>
                  <p className="mt-0.5 text-[13.5px] text-[var(--muted)] leading-relaxed">
                    {message.errorInfo.message}
                  </p>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {message.errorInfo.actions.includes('shorter_answer') && onShorterAnswer && (
                    <button
                      type="button"
                      onClick={() => onShorterAnswer(message)}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      Shorter answer
                    </button>
                  )}

                  {message.errorInfo.actions.includes('switch_model') && onTryAnotherModel && (
                    <button
                      type="button"
                      onClick={() => onTryAnotherModel(message)}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      Switch model
                    </button>
                  )}

                  {message.errorInfo.actions.includes('retry') && onRetryMessage && (
                    <button
                      type="button"
                      disabled={countdown > 0}
                      onClick={() => onRetryMessage(message)}
                      className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {countdown > 0 ? `Retry (${countdown}s)` : 'Retry'}
                    </button>
                  )}

                  {(() => {
                    const localModel = availableModels.find((m) => m.source === 'ollama');
                    const isCloudFailure =
                      providerName !== 'Ollama' &&
                      (message.errorInfo?.code === 'NO_TOKENS' ||
                        message.errorInfo?.code === 'RATE_LIMIT' ||
                        message.errorInfo?.code === 'RATE_LIMIT_TOKENS' ||
                        message.errorInfo?.code === 'PROVIDER_ERROR');
                    if (isCloudFailure && localModel && onTryFallbackModel) {
                      return (
                        <button
                          type="button"
                          onClick={() => onTryFallbackModel(message, localModel.id)}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--signal)] px-2.5 py-1 text-[12px] font-medium text-[var(--signal-ink)] hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          <span>Switch to local model</span>
                          <ArrowRight className="size-3" />
                        </button>
                      );
                    }
                    const fallback = availableModels.find(
                      (m) => m.id !== message.modelId && m.id !== message.failedModelId && !m.noTokens && !m.noKey
                    );
                    if (!fallback || !onTryFallbackModel) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => onTryFallbackModel(message, fallback.id)}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--signal)] px-2.5 py-1 text-[12px] font-medium text-[var(--signal-ink)] hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        <span>Try {fallback.name}</span>
                        <ArrowRight className="size-3" />
                      </button>
                    );
                  })()}
                </div>

                {/* Collapsed Details toggle */}
                {message.errorInfo.details && (
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => setDetailsOpen((o) => !o)}
                      className="inline-flex items-center gap-1 text-[12px] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                    >
                      {detailsOpen ? (
                        <ChevronDown className="size-3.5" />
                      ) : (
                        <ChevronRight className="size-3.5" />
                      )}
                      <span>Details</span>
                    </button>
                    {detailsOpen && (
                      <div className="mt-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2 font-mono-code text-[11.5px] text-[var(--muted)] space-y-0.5">
                        {message.errorInfo.details.provider && (
                          <div>provider: {message.errorInfo.details.provider}</div>
                        )}
                        {message.errorInfo.details.modelId && (
                          <div>model: {message.errorInfo.details.modelId}</div>
                        )}
                        {message.errorInfo.details.statusCode !== undefined && (
                          <div>status: {message.errorInfo.details.statusCode}</div>
                        )}
                        {message.errorInfo.details.requestId && (
                          <div>request_id: {message.errorInfo.details.requestId}</div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Continue button when reply hit max_tokens (finish_reason === 'length') */}
        {message.finishReason === 'length' && !message.isStreaming && !isStreamingNow && onContinueMessage && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onContinueMessage(message)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
            >
              <span>Continue</span>
              <ArrowRight className="size-3" />
            </button>
          </div>
        )}

        {message.fallbackNote && (
          <p className="pt-1 text-[12px] text-[var(--muted)]">{message.fallbackNote}</p>
        )}

        {/* Sources Chips */}
        {message.sources && message.sources.length > 0 && (
          <SourcesRow
            sources={message.sources}
            highlightedIndex={highlightedSourceIndex}
            onHoverSource={setHighlightedSourceIndex}
          />
        )}

        {message.errorCode === 'NO_TOKENS' && !message.errorInfo && onTryAnotherModel && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onTryAnotherModel(message)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[12px] font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text)] transition-colors cursor-pointer"
            >
              Try another model
            </button>
          </div>
        )}

        {/* Model name in Geist Mono + Hover Actions under assistant message */}
        <div className="flex items-center justify-between gap-2 pt-1 relative">
          {message.modelUsed ? (
            <span className="font-mono-code text-[12px] text-[var(--muted)] select-none">
              {message.modelUsed}
            </span>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-0.5 text-[var(--muted)] opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150 select-none">
            <MessageAction
              label={copiedMessage ? "Copied" : "Copy"}
              onClick={() => handleCopyText(message.content)}
            >
              {copiedMessage ? (
                <Check className="h-3.5 w-3.5 text-[var(--accent)]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </MessageAction>

            {onRegenerate && (
              <MessageAction
                label="Regenerate"
                onClick={() => onRegenerate(message)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </MessageAction>
            )}

            {onBranch && branchableModels.length > 0 && (
              <div className="relative">
                <MessageAction
                  label="Branch with another model"
                  active={branchMenuOpen}
                  onClick={() => setBranchMenuOpen((o) => !o)}
                >
                  <GitBranch className="h-3.5 w-3.5" />
                </MessageAction>
                {branchMenuOpen && (
                  <div className="absolute bottom-full right-0 mb-1.5 w-56 max-h-60 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-popover)] z-40">
                    <div className="px-2 py-1 font-mono-code text-[10.5px] uppercase tracking-wider text-[var(--muted)]">
                      Branch with model
                    </div>
                    {branchableModels.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setBranchMenuOpen(false);
                          setMobileBranchTab('branch');
                          onBranch(message, m.id);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-left text-[12px] text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
                      >
                        <span className="truncate">{m.name}</span>
                        <span className="font-mono-code text-[10px] text-[var(--muted)] shrink-0">
                          {m.provider}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <MessageAction
              label="Good response"
              aria-pressed={thumbsRating === 'up'}
              active={thumbsRating === 'up'}
              onClick={() => setThumbsRating((prev) => (prev === 'up' ? null : 'up'))}
            >
              <ThumbsUp
                className={`h-3.5 w-3.5 ${thumbsRating === 'up' ? 'fill-current text-[var(--accent)]' : ''
                  }`}
              />
            </MessageAction>

            <MessageAction
              label="Bad response"
              aria-pressed={thumbsRating === 'down'}
              active={thumbsRating === 'down'}
              onClick={() => setThumbsRating((prev) => (prev === 'down' ? null : 'down'))}
            >
              <ThumbsDown
                className={`h-3.5 w-3.5 ${thumbsRating === 'down' ? 'fill-current text-[var(--accent)]' : ''
                  }`}
              />
            </MessageAction>

            <SpeakButton text={message.content} />

            <MessageAction
              label={shareCopied ? "Copied" : "Share"}
              onClick={handleShare}
            >
              {shareCopied ? <Check className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Share2 className="h-3.5 w-3.5" />}
            </MessageAction>
          </div>
        </div>
      </div>
    </div>
  );
};
