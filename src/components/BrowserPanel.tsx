/**
 * BrowserPanel — unified browser UI showing viewport, cursor, and action history
 * Integrates camera/screen capture, cursor animations, and action timeline
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronRight, Eye, List, Settings } from 'lucide-react';
import { BrowserViewport } from './BrowserViewport';
import { BrowserActionHistory } from './BrowserActionHistory';
import type { ActionHistoryItem } from '../hooks/useBrowserAgent';
import type { CursorState } from './BrowserCursor';

export interface BrowserPanelProps {
  isOpen?: boolean;
  screenshotBase64?: string;
  cursorState?: CursorState;
  actionHistory?: ActionHistoryItem[];
  isLive?: boolean;
  error?: string;
  viewportWidth?: number;
  viewportHeight?: number;
  onToggleOpen?: (open: boolean) => void;
  onRefreshScreenshot?: () => void;
  onDownloadScreenshot?: () => void;
  title?: string;
}

type ViewMode = 'viewport' | 'history' | 'split';

export const BrowserPanel: React.FC<BrowserPanelProps> = ({
  isOpen = true,
  screenshotBase64,
  cursorState,
  actionHistory = [],
  isLive = false,
  error,
  viewportWidth = 1280,
  viewportHeight = 720,
  onToggleOpen,
  onRefreshScreenshot,
  onDownloadScreenshot,
  title = 'Browser Agent',
}) => {
  const [viewMode, setViewMode] = useState<ViewMode>('viewport');

  const handleCopyAction = (action: any) => {
    const json = JSON.stringify(action, null, 2);
    navigator.clipboard.writeText(json).catch(() => {
      console.error('Failed to copy action');
    });
  };

  if (!isOpen) {
    return (
      <motion.button
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        onClick={() => onToggleOpen?.(true)}
        className="fixed bottom-4 right-4 p-3 rounded-full bg-[var(--accent)] text-white shadow-lg hover:scale-110 transition-transform z-40"
        title="Open browser panel"
      >
        <Eye className="size-5" />
      </motion.button>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="fixed bottom-4 right-4 z-50 rounded-lg shadow-2xl border border-[var(--border)] bg-[var(--bg)] overflow-hidden flex flex-col"
      style={{ maxWidth: '90vw', maxHeight: '90vh', width: '80vw', height: '70vh' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 bg-[var(--surface)] shrink-0">
        <div className="flex items-center gap-2">
          <div className="flex items-center justify-center size-8 rounded-lg bg-[var(--accent)]/20">
            <Eye className="size-4 text-[var(--accent)]" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">{title}</p>
            {isLive && (
              <p className="text-[11px] text-green-500 font-medium">●  Live</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {/* View mode toggles */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-2)]">
            <button
              type="button"
              onClick={() => setViewMode('viewport')}
              title="Show viewport"
              className={`p-1.5 rounded transition-colors ${
                viewMode === 'viewport'
                  ? 'bg-[var(--accent)]/20 text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Eye className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('history')}
              title="Show action history"
              className={`p-1.5 rounded transition-colors ${
                viewMode === 'history'
                  ? 'bg-[var(--accent)]/20 text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <List className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              title="Show both"
              className={`p-1.5 rounded transition-colors ${
                viewMode === 'split'
                  ? 'bg-[var(--accent)]/20 text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              <Settings className="size-4" />
            </button>
          </div>

          {/* Close button */}
          <button
            type="button"
            onClick={() => onToggleOpen?.(false)}
            className="p-1.5 rounded hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--text)] transition-colors"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden flex gap-2 p-3">
        <AnimatePresence mode="wait">
          {viewMode === 'viewport' && (
            <motion.div
              key="viewport"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col"
            >
              <BrowserViewport
                screenshotBase64={screenshotBase64}
                isLive={isLive}
                error={error}
                cursorState={cursorState}
                viewportWidth={viewportWidth}
                viewportHeight={viewportHeight}
                onRefresh={onRefreshScreenshot}
                onDownload={onDownloadScreenshot}
                title={title}
              />
            </motion.div>
          )}

          {viewMode === 'history' && (
            <motion.div
              key="history"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex flex-col"
            >
              <BrowserActionHistory
                items={actionHistory}
                maxVisible={10}
                onCopyAction={handleCopyAction}
              />
            </motion.div>
          )}

          {viewMode === 'split' && (
            <motion.div
              key="split"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex-1 flex gap-2 min-w-0"
            >
              {/* Left: viewport (60%) */}
              <div className="flex-1 min-w-0 basis-3/5 flex flex-col">
                <BrowserViewport
                  screenshotBase64={screenshotBase64}
                  isLive={isLive}
                  error={error}
                  cursorState={cursorState}
                  viewportWidth={viewportWidth}
                  viewportHeight={viewportHeight}
                  onRefresh={onRefreshScreenshot}
                  onDownload={onDownloadScreenshot}
                  title={title}
                />
              </div>

              {/* Divider */}
              <div className="w-px bg-[var(--border)]" />

              {/* Right: history (40%) */}
              <div className="flex-1 min-w-0 basis-2/5 flex flex-col">
                <BrowserActionHistory
                  items={actionHistory}
                  maxVisible={6}
                  onCopyAction={handleCopyAction}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Footer - stats */}
      {actionHistory.length > 0 && (
        <div className="border-t border-[var(--border)] px-4 py-2 bg-[var(--surface)] text-[11px] text-[var(--muted)] shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span>
              {actionHistory.filter((i) => i.status === 'success').length} successful ·{' '}
              {actionHistory.filter((i) => i.status === 'error').length} errors ·{' '}
              {actionHistory.length} total actions
            </span>
          </div>
        </div>
      )}
    </motion.div>
  );
};
