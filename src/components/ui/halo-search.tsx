"use client";

import React from 'react';
import { motion } from 'motion/react';
import { Search, X } from 'lucide-react';

export interface HaloSearchInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  isLoading?: boolean;
  loadingText?: string;
  loadingStaggerSec?: number;
  loadingCharDurationSec?: number;
  blobTranslucent?: boolean;
  onClear?: () => void;
}

export function HaloSearchInput({
  isLoading = false,
  loadingText = 'Working on it…',
  loadingStaggerSec = 0.044,
  loadingCharDurationSec = 0.42,
  blobTranslucent = false,
  onClear,
  value,
  className = '',
  ...rest
}: HaloSearchInputProps) {
  const hasValue = typeof value === 'string' ? value.length > 0 : Boolean(value);

  return (
    <div
      className={`group relative flex items-center rounded-xl border border-[var(--border)] p-[1px] transition-shadow focus-within:ring-2 focus-within:ring-[var(--accent)]/40 ${
        blobTranslucent ? 'bg-[var(--surface)]/75 backdrop-blur-md' : 'bg-[var(--surface)]'
      } ${className}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-[1px] rounded-xl opacity-0 transition-opacity duration-300 group-focus-within:opacity-100 ${
          isLoading ? 'opacity-100 motion-safe:animate-pulse' : ''
        }`}
        style={{
          background:
            'linear-gradient(120deg, rgba(124,255,178,0.22), rgba(124,106,247,0.18), rgba(125,211,199,0.22))',
          zIndex: 0,
        }}
      />
      <div className="relative z-10 flex w-full items-center gap-2 rounded-[11px] bg-[var(--bg)]/90 px-3 py-2">
        <Search className="size-4 shrink-0 text-[var(--muted)]" aria-hidden="true" />
        <div className="relative flex-1">
          {isLoading && !hasValue ? (
            <div
              aria-live="polite"
              className="flex items-center text-sm text-[var(--muted)] select-none"
            >
              {loadingText.split('').map((ch, idx) => (
                <motion.span
                  key={`${ch}-${idx}`}
                  animate={{ opacity: [0.35, 1, 0.35] }}
                  transition={{
                    repeat: Infinity,
                    duration: loadingCharDurationSec * 2,
                    delay: idx * loadingStaggerSec,
                  }}
                >
                  {ch === ' ' ? '\u00A0' : ch}
                </motion.span>
              ))}
            </div>
          ) : null}
          <input
            value={value}
            className={`w-full bg-transparent text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none ${
              isLoading && !hasValue ? 'opacity-0' : ''
            }`}
            {...rest}
          />
        </div>
        {(hasValue || isLoading) && onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear input"
            className="flex size-6 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
