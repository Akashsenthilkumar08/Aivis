/**
 * BrowserViewport — displays live browser session screenshot
 * Shows what the browser agent is seeing with optional cursor overlay
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Maximize2, Minimize2, Download, RefreshCw, AlertCircle } from 'lucide-react';
import { BrowserCursor, type CursorState } from './BrowserCursor';

export interface BrowserViewportProps {
  screenshotBase64?: string;
  isLive?: boolean;
  error?: string;
  cursorState?: CursorState;
  viewportWidth?: number;
  viewportHeight?: number;
  onRefresh?: () => void;
  onDownload?: () => void;
  title?: string;
}

export const BrowserViewport: React.FC<BrowserViewportProps> = ({
  screenshotBase64,
  isLive = false,
  error,
  cursorState,
  viewportWidth = 1280,
  viewportHeight = 720,
  onRefresh,
  onDownload,
  title = 'Browser View',
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [imageUrl, setImageUrl] = useState<string>('');

  useEffect(() => {
    if (screenshotBase64) {
      const url = `data:image/png;base64,${screenshotBase64}`;
      setImageUrl(url);
    }
  }, [screenshotBase64]);

  if (error) {
    return (
      <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="size-5 shrink-0 text-red-500 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-red-400">Browser Error</p>
            <p className="text-xs text-red-300 mt-1">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!imageUrl) {
    return (
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 flex items-center justify-center min-h-64">
        <div className="text-center">
          <div className="inline-flex items-center justify-center size-12 rounded-lg bg-[var(--accent)]/10 mb-3">
            <RefreshCw className="size-6 text-[var(--accent)] motion-safe:animate-spin" />
          </div>
          <p className="text-sm text-[var(--muted)]">Waiting for browser session…</p>
        </div>
      </div>
    );
  }

  const containerClasses =
    'relative bg-black rounded-lg overflow-hidden border border-[var(--border)] group/viewport';
  const fullscreenClasses = 'fixed inset-0 z-50 rounded-none';

  return (
    <>
      {/* Fullscreen backdrop */}
      <AnimatePresence>
        {isFullscreen && (
          <motion.div
            key="fullscreen-bg"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm"
            onClick={() => setIsFullscreen(false)}
          />
        )}
      </AnimatePresence>

      {/* Viewport */}
      <motion.div
        className={isFullscreen ? `${containerClasses} ${fullscreenClasses}` : containerClasses}
        layout
        initial={isFullscreen ? undefined : false}
        animate={isFullscreen ? undefined : false}
        onClick={(e) => {
          // Prevent closing fullscreen on accidental clicks inside viewport
          if (e.currentTarget === e.target) {
            setIsFullscreen(false);
          }
        }}
      >
        {/* Header */}
        <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-2 bg-gradient-to-b from-black/60 to-transparent p-3 opacity-0 group-hover/viewport:opacity-100 transition-opacity">
          <div className="flex items-center gap-2 min-w-0">
            {isLive && (
              <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-red-500/90 text-white text-xs font-medium shrink-0">
                <div className="size-2 rounded-full bg-white motion-safe:animate-pulse" />
                LIVE
              </div>
            )}
            <span className="text-xs font-medium text-white truncate">{title}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {onDownload && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDownload();
                }}
                title="Download screenshot"
                className="p-1.5 rounded hover:bg-white/20 text-white transition-colors"
              >
                <Download className="size-4" />
              </button>
            )}
            {onRefresh && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRefresh();
                }}
                title="Refresh screenshot"
                className="p-1.5 rounded hover:bg-white/20 text-white transition-colors"
              >
                <RefreshCw className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsFullscreen(!isFullscreen);
              }}
              title={isFullscreen ? 'Exit fullscreen' : 'View fullscreen'}
              className="p-1.5 rounded hover:bg-white/20 text-white transition-colors"
            >
              {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </div>
        </div>

        {/* Screenshot image */}
        <div
          className="relative w-full"
          style={{
            aspectRatio: `${viewportWidth} / ${viewportHeight}`,
          }}
        >
          <img
            src={imageUrl}
            alt={title}
            className="w-full h-full object-contain bg-black"
            crossOrigin="anonymous"
          />

          {/* Cursor overlay */}
          {cursorState && <BrowserCursor state={cursorState} viewportWidth={viewportWidth} viewportHeight={viewportHeight} />}
        </div>

        {/* Loading indicator */}
        {isLive && (
          <div className="absolute bottom-3 right-3 flex items-center gap-2 px-2 py-1 rounded-full bg-black/60 text-white text-[11px] font-medium">
            <div className="flex gap-1">
              <motion.div
                className="size-1.5 rounded-full bg-blue-400"
                animate={{ scale: [1, 0.5, 1] }}
                transition={{ duration: 1.2, repeat: Infinity }}
              />
              <motion.div
                className="size-1.5 rounded-full bg-blue-400"
                animate={{ scale: [1, 0.5, 1] }}
                transition={{ duration: 1.2, repeat: Infinity, delay: 0.2 }}
              />
              <motion.div
                className="size-1.5 rounded-full bg-blue-400"
                animate={{ scale: [1, 0.5, 1] }}
                transition={{ duration: 1.2, repeat: Infinity, delay: 0.4 }}
              />
            </div>
          </div>
        )}
      </motion.div>

      {/* Info footer */}
      <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--muted)]">
        <span>
          {viewportWidth}×{viewportHeight}
        </span>
        {isLive && (
          <span className="flex items-center gap-1">
            <div className="size-2 rounded-full bg-green-500 motion-safe:animate-pulse" />
            Live capture active
          </span>
        )}
      </div>
    </>
  );
};
