"use client";

import React, { useEffect, useState } from 'react';
import { SearchStage, type SearchStageState } from './SearchStage';
import { SEARCH_ENGINE_NAME, type AnimationSpeed } from './timing';

const SAMPLE_QUERIES = [
  'புதிய தலைமுறை latest news',
  'Madan Gowri latest video',
  'best laptop under 60000 in India',
];

export const InternetKingPreview: React.FC = () => {
  const [speed, setSpeed] = useState<AnimationSpeed>('normal');
  const [queryIdx, setQueryIdx] = useState(0);
  const [runKey, setRunKey] = useState(0);
  const [state, setState] = useState<SearchStageState>({
    active: true,
    query: SAMPLE_QUERIES[0],
    phase: 'submit',
    providers: [],
    results: [],
    pagesReadCount: 0,
    answer: '',
  });

  useEffect(() => {
    const q = SAMPLE_QUERIES[queryIdx];
    const timers: number[] = [];
    setState({
      active: true,
      query: q,
      phase: 'submit',
      providers: [
        { id: 'tavily', label: 'Tavily Web', status: 'running', count: 0 },
        { id: 'google_news', label: 'Google News', status: 'running', count: 0 },
        { id: 'wikipedia', label: 'Wikipedia', status: 'running', count: 0 },
      ],
      results: [],
      pagesReadCount: 0,
      answer: '',
    });

    timers.push(
      window.setTimeout(() => {
        setState((s) => ({
          ...s,
          providers: [
            { id: 'tavily', label: 'Tavily Web', status: 'ok', count: 6, latencyMs: 420 },
            { id: 'google_news', label: 'Google News', status: 'ok', count: 4, latencyMs: 510 },
            { id: 'wikipedia', label: 'Wikipedia', status: 'failed', count: 0, latencyMs: 800 },
          ],
          results: [
            {
              title: `${q} — Live Coverage & Updates`,
              url: 'https://example.com/news/1',
              snippet: 'Latest verified reporting and key highlights from multiple sources.',
              source: 'Tavily Web',
              domain: 'example.com',
            },
            {
              title: `${q} — Video Report`,
              url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
              snippet: 'YouTube video report',
              source: 'YouTube',
              domain: 'youtube.com',
            },
          ],
        }));
      }, 1800)
    );

    timers.push(
      window.setTimeout(() => {
        setState((s) => ({
          ...s,
          phase: 'reading',
          readingUrl: 'https://example.com/news/1',
          pagesReadCount: 1,
        }));
      }, 2600)
    );

    timers.push(
      window.setTimeout(() => {
        setState((s) => ({
          ...s,
          phase: 'done',
          readingUrl: undefined,
          pagesReadCount: 2,
          answer: `Summary for "${q}" with citations [1][2] synthesized cleanly by ${SEARCH_ENGINE_NAME}.`,
        }));
      }, 3600)
    );

    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [queryIdx, runKey]);

  return (
    <div className="min-h-screen bg-[var(--bg)] p-6 text-[var(--text)]">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold">{SEARCH_ENGINE_NAME} Animation Preview</h1>
            <p className="text-xs text-[var(--muted)]">
              Dev preview for SearchStage + AivisCursor + Intl.Segmenter grapheme typing
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <select
              value={queryIdx}
              onChange={(e) => setQueryIdx(Number(e.target.value))}
              className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1"
            >
              {SAMPLE_QUERIES.map((q, i) => (
                <option key={q} value={i}>
                  {q}
                </option>
              ))}
            </select>
            <select
              value={speed}
              onChange={(e) => setSpeed(e.target.value as AnimationSpeed)}
              className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1"
            >
              <option value="slow">Slow</option>
              <option value="normal">Normal</option>
              <option value="fast">Fast</option>
            </select>
            <button
              type="button"
              onClick={() => setRunKey((k) => k + 1)}
              className="rounded bg-[var(--accent)] px-3 py-1 font-medium text-[var(--accent-contrast)] cursor-pointer"
            >
              Replay
            </button>
          </div>
        </div>

        <SearchStage state={state} speed={speed} onRetry={() => setRunKey((k) => k + 1)} />
      </div>
    </div>
  );
};
