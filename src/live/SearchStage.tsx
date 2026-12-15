"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Minus,
  Plus,
  RotateCw,
  Search,
  Sparkles,
  Square,
  Star,
  X,
  AlertCircle,
} from 'lucide-react';
import { AivisCursor } from './AivisCursor';
import { splitGraphemes } from './grapheme';
import { ANIMATION_TIMINGS, SEARCH_ENGINE_NAME, type AnimationSpeed } from './timing';

export interface SearchStageResultItem {
  title: string;
  url: string;
  snippet?: string;
  source: string;
  sourceType?: string;
  domain?: string;
  favicon?: string;
  publishedAt?: string;
}

export interface SearchStageProviderRow {
  id: string;
  label: string;
  status: 'running' | 'ok' | 'failed' | 'skipped';
  count: number;
  latencyMs?: number;
}

export interface SearchStageState {
  active: boolean;
  query: string;
  phase:
    | 'idle'
    | 'cursor_enter'
    | 'open_chrome'
    | 'focus_search'
    | 'typing'
    | 'submit'
    | 'reading'
    | 'summary'
    | 'done'
    | 'error';
  providers: SearchStageProviderRow[];
  results: SearchStageResultItem[];
  readingUrl?: string;
  pagesReadCount: number;
  answer: string;
  error?: string;
}

export interface SearchStageProps {
  state: SearchStageState;
  speed?: AnimationSpeed;
  onSkip?: () => void;
  onRetry?: () => void;
}

export const SearchStage: React.FC<SearchStageProps> = ({
  state,
  speed = 'normal',
  onSkip,
  onRetry,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const timing = ANIMATION_TIMINGS[speed];

  const [windowOpen, setWindowOpen] = useState(false);
  const [typedText, setTypedText] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchBtnPressed, setSearchBtnPressed] = useState(false);
  const [clickedResultIdx, setClickedResultIdx] = useState<number | null>(null);
  const [cursorPos, setCursorPos] = useState({ x: 420, y: 310, clicking: false, visible: false });
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  const graphemes = useMemo(() => splitGraphemes(state.query), [state.query]);

  // Drive visual choreography from incoming search state
  useEffect(() => {
    if (!state.active) {
      clearTimers();
      setWindowOpen(false);
      setTypedText('');
      setSearchFocused(false);
      setSearchBtnPressed(false);
      setClickedResultIdx(null);
      setCursorPos({ x: 420, y: 310, clicking: false, visible: false });
      return;
    }

    if (prefersReducedMotion) {
      setWindowOpen(true);
      setSearchFocused(true);
      setTypedText(state.query);
      setClickedResultIdx(state.results.length > 0 ? 0 : null);
      setCursorPos((p) => ({ ...p, visible: false }));
      return;
    }

    clearTimers();
    setWindowOpen(false);
    setTypedText('');
    setSearchFocused(false);
    setSearchBtnPressed(false);
    setClickedResultIdx(null);
    setCursorPos({ x: 430, y: 320, clicking: false, visible: true });

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(fn, ms);
      timersRef.current.push(id);
    };

    // 1. Glide to Chrome/Edge taskbar icon
    schedule(() => {
      setCursorPos({ x: 250, y: 348, clicking: false, visible: true });
    }, 60);

    // 2. Click browser icon -> open window
    schedule(() => {
      setCursorPos({ x: 250, y: 348, clicking: true, visible: true });
      setWindowOpen(true);
    }, timing.cursorEnterMs + 140);

    // 3. Move to search bar
    const focusAt = timing.cursorEnterMs + timing.openChromeMs;
    schedule(() => {
      setCursorPos({ x: 210, y: 88, clicking: false, visible: true });
      setSearchFocused(true);
    }, focusAt);

    // 4. Grapheme-safe typing
    let elapsed = focusAt + timing.focusSearchMs;
    graphemes.forEach((g, idx) => {
      const jitter = Math.floor(Math.random() * timing.charJitterMs);
      const pause = g === ' ' ? timing.spacePauseMs : 0;
      elapsed += timing.charBaseMs + jitter + pause;
      schedule(() => {
        setTypedText(graphemes.slice(0, idx + 1).join(''));
      }, elapsed);
    });

    // 5. Glide to Search button and click it
    schedule(() => {
      setCursorPos({ x: 422, y: 88, clicking: false, visible: true });
    }, elapsed + 80);

    schedule(() => {
      setSearchBtnPressed(true);
      setCursorPos({ x: 422, y: 88, clicking: true, visible: true });
      schedule(() => {
        setSearchBtnPressed(false);
        setCursorPos({ x: 250, y: 175, clicking: false, visible: true });
      }, 280);
    }, elapsed + 260);

    return () => clearTimers();
  }, [state.active, state.query, prefersReducedMotion, timing, graphemes]);

  // Move cursor to inspect results, then click the 99% best match, then fade out on done
  useEffect(() => {
    if (!state.active || prefersReducedMotion) return;
    if (state.phase === 'reading' || state.phase === 'summary') {
      setCursorPos({ x: 185, y: 182, clicking: false, visible: true });
      const t = window.setTimeout(() => {
        setClickedResultIdx(0);
        setCursorPos({ x: 185, y: 182, clicking: true, visible: true });
      }, 260);
      return () => window.clearTimeout(t);
    } else if (state.phase === 'done' || state.phase === 'error') {
      if (state.results.length > 0) setClickedResultIdx(0);
      setCursorPos({ x: 460, y: 300, clicking: false, visible: false });
    }
  }, [state.active, state.phase, state.results.length, prefersReducedMotion]);

  if (!state.active) return null;

  const statusAnnouncement =
    state.phase === 'error'
      ? `${SEARCH_ENGINE_NAME} search failed: ${state.error || 'Unknown error'}`
      : state.phase === 'done'
        ? `${SEARCH_ENGINE_NAME} finished searching for ${state.query}`
        : `Aivis is searching with ${SEARCH_ENGINE_NAME} for ${state.query}`;

  return (
    <div className="relative mx-auto w-full max-w-[540px] select-none">
      {/* Screen-reader live announcement */}
      <span className="sr-only" aria-live="polite">
        {statusAnnouncement}
      </span>

      <div
        aria-hidden="true"
        className="relative h-[372px] w-full overflow-hidden rounded-2xl border border-[var(--border)] bg-[#0b0e14] shadow-2xl"
      >
        {/* Mock Chrome Window */}
        <motion.div
          initial={false}
          animate={
            windowOpen
              ? { opacity: 1, scale: 1, y: 0 }
              : { opacity: 0, scale: 0.92, y: 14 }
          }
          transition={{ duration: prefersReducedMotion ? 0.15 : 0.42, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-[332px] flex-col overflow-hidden rounded-t-2xl bg-[#111620] text-[#e8ecf3]"
        >
          {/* Tab Bar */}
          <div className="flex items-center justify-between border-b border-white/10 bg-[#0b0e14] px-3 py-1.5 text-xs">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1.5 rounded-t-lg bg-[#111620] px-2.5 py-1 text-[11px] font-medium">
                <Sparkles className="size-3 text-[var(--accent)]" />
                <span className="max-w-[160px] truncate">
                  {SEARCH_ENGINE_NAME} — {state.query}
                </span>
              </div>
              <Plus className="size-3.5 text-white/40" />
            </div>
            <div className="flex items-center gap-2 text-white/40">
              <Minus className="size-3" />
              <Square className="size-2.5" />
              <X className="size-3" />
            </div>
          </div>

          {/* Toolbar & Address / Search Bar */}
          <div className="flex items-center gap-2 border-b border-white/10 bg-[#141a26] px-3 py-2">
            <div className="flex items-center gap-1.5 text-white/45">
              <ArrowLeft className="size-3.5" />
              <ArrowRight className="size-3.5" />
              <RotateCw className={`size-3.5 ${state.results.length === 0 ? 'animate-spin text-[var(--accent)]' : ''}`} />
            </div>

            <div
              className={`flex flex-1 items-center gap-2 rounded-full border px-3 py-1 text-xs transition-all ${
                searchBtnPressed
                  ? 'border-[var(--accent)] bg-[var(--accent)]/15 ring-2 ring-[var(--accent)]/40'
                  : searchFocused
                    ? 'border-[var(--accent)]/80 bg-[#0b0e14] ring-2 ring-[var(--accent)]/25'
                    : 'border-white/10 bg-[#0b0e14]'
              }`}
            >
              {state.results.length > 0 ? (
                <Lock className="size-3 shrink-0 text-[var(--accent)]" />
              ) : (
                <Search className="size-3 shrink-0 text-white/50" />
              )}
              <span className="flex-1 truncate font-mono text-[11px]">
                {typedText || state.query}
                {searchFocused && state.results.length === 0 && (
                  <span className="ml-0.5 inline-block h-3.5 w-[1.5px] animate-pulse bg-[var(--accent)] align-middle" />
                )}
              </span>
            </div>

            <div
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-all ${
                searchBtnPressed
                  ? 'scale-95 bg-[var(--accent)] text-[#04130c] shadow-[0_0_12px_rgba(124,255,178,0.5)]'
                  : 'bg-white/10 text-white/80'
              }`}
            >
              <Search className="size-3" />
              <span>Search</span>
            </div>

            <div className="flex items-center gap-2 text-white/45">
              <Star className="size-3.5" />
              <div className="flex size-5 items-center justify-center rounded-full bg-[var(--accent)]/20 text-[10px] font-bold text-[var(--accent)]">
                A
              </div>
            </div>
          </div>

          {/* Content Area */}
          <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
            {/* Live Provider Badges */}
            {state.providers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {state.providers.map((p) => (
                  <span
                    key={p.id}
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] ${
                      p.status === 'ok'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : p.status === 'failed'
                          ? 'border-red-500/30 bg-red-500/10 text-red-300'
                          : 'border-white/10 bg-white/5 text-white/60'
                    }`}
                  >
                    {p.status === 'running' && <Loader2 className="size-2.5 animate-spin" />}
                    <span>{p.label}</span>
                    {p.status === 'ok' && <span className="opacity-75">({p.count})</span>}
                  </span>
                ))}
              </div>
            )}

            {/* Shimmer while waiting */}
            {state.results.length === 0 && state.phase !== 'error' && (
              <div className="space-y-2 pt-1">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-11 animate-pulse rounded-lg bg-white/5" />
                ))}
              </div>
            )}

            {/* Streamed Results */}
            {state.results.slice(0, 4).map((r, idx) => {
              const confidencePct = idx === 0 ? 99 : idx === 1 ? 91 : idx === 2 ? 84 : 78;
              const isChosen = clickedResultIdx === idx || state.readingUrl === r.url;
              return (
              <motion.div
                key={r.url + idx}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.05 }}
                className={`rounded-lg border p-2 transition-all ${
                  isChosen
                    ? 'border-[var(--accent)] bg-[var(--accent)]/12 ring-1 ring-[var(--accent)]/40'
                    : 'border-white/10 bg-white/[0.03]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {r.favicon ? (
                      <img src={r.favicon} alt="" className="size-3.5 shrink-0 rounded-sm" />
                    ) : (
                      <Globe className="size-3.5 shrink-0 text-white/50" />
                    )}
                    <span className="truncate font-medium text-white/95">{r.title}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                        idx === 0
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-white/10 text-white/60'
                      }`}
                    >
                      {confidencePct}% match
                    </span>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/70">
                      {r.source}
                    </span>
                  </div>
                </div>
                {r.snippet && (
                  <p className="mt-1 line-clamp-1 text-[11px] text-white/55">{r.snippet}</p>
                )}
              </motion.div>
              );
            })}

            {/* Synthesized Answer Preview */}
            {state.answer && (
              <div className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent)]/5 p-2.5">
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent)]">
                  <CheckCircle2 className="size-3.5" />
                  <span>{SEARCH_ENGINE_NAME} Summary</span>
                </div>
                <p className="line-clamp-3 text-[11px] leading-relaxed text-white/85">
                  {state.answer}
                </p>
              </div>
            )}

            {/* Error State */}
            {state.phase === 'error' && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-red-300">
                <div className="flex items-center gap-2 text-xs">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{state.error || 'Search failed.'}</span>
                </div>
                {onRetry && (
                  <button
                    type="button"
                    onClick={onRetry}
                    className="rounded bg-white/10 px-2 py-1 text-[11px] text-white hover:bg-white/20 cursor-pointer"
                  >
                    Try again
                  </button>
                )}
              </div>
            )}
          </div>
        </motion.div>

        {/* Bottom Fake Taskbar */}
        <div className="flex h-[40px] items-center justify-center gap-3 border-t border-white/10 bg-[#080a0f] px-4">
          <div
            className={`flex size-7 items-center justify-center rounded-lg border transition-all ${
              windowOpen
                ? 'border-[var(--accent)]/60 bg-[var(--accent)]/15'
                : 'border-white/15 bg-white/5'
            }`}
          >
            <Globe className="size-4 text-[var(--accent)]" />
          </div>
          <span className="text-[11px] text-white/50">
            {state.phase === 'reading'
              ? `Reading pages (${state.pagesReadCount})…`
              : state.phase === 'done'
                ? 'Done'
                : `${SEARCH_ENGINE_NAME} active`}
          </span>
          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="ml-auto flex items-center gap-1 rounded px-2 py-0.5 text-[10px] text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <span>Skip</span>
              <ExternalLink className="size-2.5" />
            </button>
          )}
        </div>

        {/* Animated Aivis Cursor */}
        <AivisCursor
          x={cursorPos.x}
          y={cursorPos.y}
          clicking={cursorPos.clicking}
          visible={cursorPos.visible}
          label="Aivis"
        />
      </div>
    </div>
  );
};
