"use client";

import React from 'react';
import { motion } from 'motion/react';
import { IllustrationCursor } from '../components/ui/illustration-cursor';

export interface AivisCursorProps {
  x: number;
  y: number;
  clicking?: boolean;
  visible?: boolean;
  label?: string;
  durationSec?: number;
}

export const AivisCursor: React.FC<AivisCursorProps> = ({
  x,
  y,
  clicking = false,
  visible = true,
  label = 'Aivis',
  durationSec = 0.36,
}) => {
  if (!visible) return null;

  return (
    <motion.div
      aria-hidden="true"
      initial={{ opacity: 0, x, y, scale: 0.9 }}
      animate={{
        opacity: 1,
        x,
        y,
        scale: clicking ? 0.92 : 1,
      }}
      exit={{ opacity: 0, scale: 0.85 }}
      transition={{
        x: { duration: durationSec, ease: [0.22, 1, 0.36, 1] },
        y: { duration: durationSec, ease: [0.22, 1, 0.36, 1] },
        opacity: { duration: 0.2 },
        scale: { duration: 0.12 },
      }}
      className="pointer-events-none absolute top-0 left-0 z-30 will-change-transform"
    >
      {clicking && (
        <span
          className="absolute -top-2 -left-2 size-6 rounded-full border-2 border-[var(--accent)] animate-ping"
          aria-hidden="true"
        />
      )}
      <IllustrationCursor label={label} color="var(--accent, #7cffb2)" />
    </motion.div>
  );
};
