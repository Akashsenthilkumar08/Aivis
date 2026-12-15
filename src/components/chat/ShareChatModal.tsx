import React, { useState, useEffect } from 'react';
import {
  Share2,
  Copy,
  Check,
  ExternalLink,
  X,
  MessageSquare,
  Sparkles,
  Globe,
  Loader2,
} from 'lucide-react';
import { ChatSession, ChatMessage } from '../../types/chat';

interface ShareChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  session?: ChatSession | null;
  selectedMessage?: ChatMessage | null;
}

export const ShareChatModal: React.FC<ShareChatModalProps> = ({
  isOpen,
  onClose,
  session,
  selectedMessage,
}) => {
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setCopied(false);
      setError(null);
      return;
    }

    const generateLink = async () => {
      setLoading(true);
      setError(null);

      try {
        const payload = selectedMessage
          ? {
              title: session?.title || 'Shared Response',
              messages: [selectedMessage],
            }
          : {
              session,
              title: session?.title || 'Shared Conversation',
              messages: session?.messages || [],
            };

        const res = await fetch('/api/share', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const data = await res.json();
          setShareUrl(data.shareUrl || `${window.location.origin}/?share=${data.shareId}`);
        } else {
          // Fallback to client-side encoded share ID
          const fallbackId = 'sh_' + Date.now().toString(36);
          const localKey = `shared_chat_${fallbackId}`;
          localStorage.setItem(localKey, JSON.stringify(payload));
          setShareUrl(`${window.location.origin}/?share=${fallbackId}`);
        }
      } catch (e: any) {
        // Fallback to client-side state
        const fallbackId = 'sh_' + Date.now().toString(36);
        const localKey = `shared_chat_${fallbackId}`;
        const payload = {
          title: session?.title || 'Shared Conversation',
          messages: selectedMessage ? [selectedMessage] : session?.messages || [],
        };
        localStorage.setItem(localKey, JSON.stringify(payload));
        setShareUrl(`${window.location.origin}/?share=${fallbackId}`);
      } finally {
        setLoading(false);
      }
    };

    generateLink();
  }, [isOpen, session, selectedMessage]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
      const input = document.getElementById('share-link-input') as HTMLInputElement;
      if (input) {
        input.select();
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  };

  const handleNativeShare = async () => {
    if (!shareUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: session?.title || 'Shared Conversation',
          url: shareUrl,
        });
      } catch {
        handleCopy();
      }
    } else {
      handleCopy();
    }
  };

  const messageCount = selectedMessage
    ? 1
    : (session?.messages || []).filter((m) => m.role === 'user' || m.role === 'agent').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="relative w-full max-w-lg rounded-3xl border border-slate-800 bg-slate-900/95 shadow-2xl p-6 sm:p-7 space-y-6 animate-in zoom-in-95 duration-200 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          title="Close modal"
        >
          <X className="size-4.5" />
        </button>

        {/* Header */}
        <div className="flex items-start gap-3.5 pr-8">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-tr from-indigo-600 to-blue-500 text-white shadow-lg shadow-indigo-600/30 shrink-0">
            <Share2 className="size-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <span>Share link to conversation</span>
              <Sparkles className="size-4 text-indigo-400" />
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Anyone with this link will be able to view this conversation and explore verified sources.
            </p>
          </div>
        </div>

        {/* Conversation Preview Card */}
        <div className="p-4 rounded-2xl border border-slate-800/80 bg-slate-950/60 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <MessageSquare className="size-3.5 text-indigo-400" />
              <span>{session?.title || 'AI Chat Session'}</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-800/80 border border-slate-700/60 font-mono text-[11px] text-slate-300">
              {messageCount} message{messageCount !== 1 ? 's' : ''}
            </span>
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Globe className="size-3 text-slate-500" />
            <span>Public read-only link • Direct branching supported</span>
          </div>
        </div>

        {/* Generated Link Input & Copy button */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-300">
            Shareable Link
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                id="share-link-input"
                type="text"
                readOnly
                value={loading ? 'Generating share link...' : shareUrl}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 text-xs text-slate-200 font-mono tracking-tight focus:outline-none focus:border-indigo-500 selection:bg-indigo-500/30"
              />
              {loading && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500">
                  <Loader2 className="size-4 animate-spin text-indigo-400" />
                </div>
              )}
            </div>

            <button
              onClick={handleCopy}
              disabled={loading || !shareUrl}
              className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-semibold text-xs transition-all shadow-md cursor-pointer shrink-0 ${
                copied
                  ? 'bg-emerald-600 text-white shadow-emerald-600/30'
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-600/30 hover:shadow-indigo-500/40'
              }`}
            >
              {copied ? (
                <>
                  <Check className="size-4" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="size-4" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>

          {copied && (
            <p className="text-[11px] text-emerald-400 animate-in fade-in duration-150 flex items-center gap-1">
              <Check className="size-3" /> Link copied to clipboard! Share it with anyone.
            </p>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            {shareUrl && (
              <a
                href={shareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-800/40 hover:bg-slate-800 text-xs text-slate-300 hover:text-white transition-colors"
              >
                <span>Preview</span>
                <ExternalLink className="size-3 text-slate-400" />
              </a>
            )}

            {typeof navigator !== 'undefined' && 'share' in navigator && (
              <button
                onClick={handleNativeShare}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-800 bg-slate-800/40 hover:bg-slate-800 text-xs text-slate-300 hover:text-white transition-colors"
              >
                <Share2 className="size-3 text-slate-400" />
                <span>Share via...</span>
              </button>
            )}
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl border border-slate-800 bg-slate-800/60 hover:bg-slate-700/80 text-xs font-medium text-slate-300 hover:text-white transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
