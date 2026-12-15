/**
 * BrowserActionHistory — chronological timeline of browser agent actions
 * Shows each step taken by the browser agent with status and results
 */

import React, { useRef, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Clock,
  Keyboard,
  MousePointer,
  Search,
  Copy,
  ExternalLink,
} from 'lucide-react';
import type { BrowseAction } from '../types/browser';

export interface ActionHistoryItem {
  id: string;
  step: number;
  action: BrowseAction;
  status: 'pending' | 'executing' | 'success' | 'error';
  timestamp: number;
  error?: string;
  resultSummary?: string;
}

interface BrowserActionHistoryProps {
  items: ActionHistoryItem[];
  maxVisible?: number;
  onCopyAction?: (action: BrowseAction) => void;
}

function actionToDisplayName(action: BrowseAction): {
  name: string;
  icon: React.ReactNode;
  details: string;
} {
  switch (action.type) {
    case 'goto':
      return {
        name: 'Navigate',
        icon: <ArrowRight className="size-4" />,
        details: new URL(action.url).hostname || action.url,
      };
    case 'click':
      return {
        name: 'Click',
        icon: <MousePointer className="size-4" />,
        details: action.label || action.target,
      };
    case 'type':
      return {
        name: 'Type',
        icon: <Keyboard className="size-4" />,
        details: `"${action.text.substring(0, 30)}${action.text.length > 30 ? '…' : ''}"`,
      };
    case 'press':
      return {
        name: 'Press Key',
        icon: <Keyboard className="size-4" />,
        details: action.key,
      };
    case 'scroll':
      return {
        name: 'Scroll',
        icon: <Search className="size-4" />,
        details: action.direction,
      };
    case 'wait':
      return {
        name: 'Wait',
        icon: <Clock className="size-4" />,
        details: `${action.ms}ms`,
      };
    case 'extract':
      return {
        name: 'Extract',
        icon: <Search className="size-4" />,
        details: 'Extracting results',
      };
    case 'done':
      return {
        name: 'Done',
        icon: <CheckCircle2 className="size-4" />,
        details: action.reason,
      };
  }
}

function statusColor(status: ActionHistoryItem['status']): string {
  switch (status) {
    case 'pending':
      return 'text-gray-400';
    case 'executing':
      return 'text-blue-500 motion-safe:animate-pulse';
    case 'success':
      return 'text-green-500';
    case 'error':
      return 'text-red-500';
  }
}

function statusBgColor(status: ActionHistoryItem['status']): string {
  switch (status) {
    case 'pending':
      return 'bg-gray-500/10';
    case 'executing':
      return 'bg-blue-500/10';
    case 'success':
      return 'bg-green-500/10';
    case 'error':
      return 'bg-red-500/10';
  }
}

export const BrowserActionHistory: React.FC<BrowserActionHistoryProps> = ({
  items,
  maxVisible = 8,
  onCopyAction,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to latest action
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [items.length]);

  const visibleItems = items.slice(-maxVisible);
  const hiddenCount = Math.max(0, items.length - maxVisible);

  return (
    <div className="flex flex-col h-full bg-[var(--bg)] rounded-lg border border-[var(--border)]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2 sticky top-0 bg-[var(--surface)] z-10">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--text)]">Browser Actions</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent)]/20 text-[var(--accent)]">
            {items.length}
          </span>
        </div>
        {items.some((i) => i.status === 'executing') && (
          <div className="flex items-center gap-1 text-[11px] text-blue-500 motion-safe:animate-pulse">
            <div className="size-2 rounded-full bg-blue-500" />
            Live
          </div>
        )}
      </div>

      {/* Timeline */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto space-y-1 p-2"
      >
        {hiddenCount > 0 && (
          <div className="text-center py-2 px-2">
            <p className="text-[11px] text-[var(--muted)]">
              +{hiddenCount} earlier actions
            </p>
          </div>
        )}

        <AnimatePresence mode="popLayout">
          {visibleItems.map((item, idx) => {
            const { name, icon, details } = actionToDisplayName(item.action);
            const isLast = idx === visibleItems.length - 1;

            return (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, x: -10, height: 0 }}
                animate={{ opacity: 1, x: 0, height: 'auto' }}
                exit={{ opacity: 0, x: -10, height: 0 }}
                transition={{
                  duration: 0.3,
                  ease: 'easeOut',
                }}
                className={`group rounded-lg border ${
                  item.status === 'error'
                    ? 'border-red-500/30 bg-red-500/5'
                    : item.status === 'executing'
                      ? 'border-blue-500/30 bg-blue-500/5'
                      : item.status === 'success'
                        ? 'border-green-500/30 bg-green-500/5'
                        : 'border-[var(--border)] bg-[var(--surface)]/50'
                } p-2 transition-colors hover:bg-[var(--surface)] cursor-pointer`}
              >
                {/* Action header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    {/* Step number & icon */}
                    <div className={`flex items-center gap-1 shrink-0 ${statusColor(item.status)}`}>
                      <span className="text-[10px] font-mono font-semibold">#{item.step}</span>
                      <div className="size-4 flex items-center justify-center rounded-full bg-current/20">
                        {item.status === 'error' ? (
                          <AlertCircle className="size-3" />
                        ) : (
                          icon
                        )}
                      </div>
                    </div>

                    {/* Action name & details */}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[var(--text)]">{name}</p>
                      <p className="text-[11px] text-[var(--muted)] truncate">{details}</p>
                    </div>
                  </div>

                  {/* Status badge */}
                  <div className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded ${statusBgColor(item.status)} ${statusColor(item.status)}`}>
                    {item.status === 'pending' ? 'Pending' : item.status === 'executing' ? 'Running…' : item.status === 'success' ? '✓ Done' : '✗ Error'}
                  </div>
                </div>

                {/* Error message */}
                {item.error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-1.5 rounded-sm bg-red-500/10 p-1.5 text-[11px] text-red-400 font-mono"
                  >
                    {item.error}
                  </motion.div>
                )}

                {/* Result summary */}
                {item.resultSummary && item.status === 'success' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mt-1.5 text-[11px] text-green-400 italic"
                  >
                    {item.resultSummary}
                  </motion.div>
                )}

                {/* Copy action button */}
                {onCopyAction && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCopyAction(item.action);
                    }}
                    className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-[var(--muted)] hover:text-[var(--accent)] opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Copy action as JSON"
                  >
                    <Copy className="size-3" />
                    Copy JSON
                  </button>
                )}

                {/* Timeline connector */}
                {!isLast && (
                  <div className="absolute left-4 top-full h-1 w-0.5 bg-[var(--border)]/50" />
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>

        <div ref={endRef} />
      </div>

      {/* Footer - stats */}
      {items.length > 0 && (
        <div className="border-t border-[var(--border)] px-3 py-2 bg-[var(--surface)]/50 text-[11px] text-[var(--muted)]">
          <div className="flex items-center justify-between gap-2">
            <span>
              {items.filter((i) => i.status === 'success').length} successful ·{' '}
              {items.filter((i) => i.status === 'error').length} errors
            </span>
            {items.length > 0 && (
              <span>
                {Math.round((items.length * 100) / (items.length + 10))}% progress
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
