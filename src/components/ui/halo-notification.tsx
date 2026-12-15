"use client";

import React from 'react';
import { motion } from 'motion/react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

export interface HaloPolishedNotificationProps {
  title: string;
  description?: string;
  politeness?: 'status' | 'alert';
  slideFrom?: 'top' | 'bottom';
  messageKey?: string;
  onDismiss?: () => void;
  className?: string;
}

export function HaloPolishedNotification({
  title,
  description,
  politeness = 'status',
  slideFrom = 'bottom',
  messageKey,
  onDismiss,
  className = '',
}: HaloPolishedNotificationProps) {
  const initialY = slideFrom === 'top' ? -18 : 18;

  return (
    <motion.div
      key={messageKey}
      role={politeness === 'alert' ? 'alert' : 'status'}
      aria-live={politeness === 'alert' ? 'assertive' : 'polite'}
      initial={{ opacity: 0, y: initialY, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: initialY, scale: 0.97 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className={`relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]/90 px-4 py-3 shadow-lg backdrop-blur-md ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          background:
            politeness === 'alert'
              ? 'radial-gradient(circle at top left, rgba(239,68,68,0.35), transparent 65%)'
              : 'radial-gradient(circle at top left, var(--accent), transparent 65%)',
        }}
      />
      <div className="relative flex items-start gap-3">
        {politeness === 'alert' ? (
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-500" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-[var(--text)]">{title}</p>
          {description && (
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--muted)]">{description}</p>
          )}
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="rounded p-1 text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] transition-colors cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
    </motion.div>
  );
}
