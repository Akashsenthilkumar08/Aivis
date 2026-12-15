"use client";

import React from 'react';

export interface IllustrationCursorProps {
  label?: string;
  className?: string;
  color?: string;
}

export function IllustrationCursor({
  label = 'Aivis',
  className = '',
  color = '#7cffb2',
}: IllustrationCursorProps) {
  return (
    <div className={`pointer-events-none relative inline-flex items-start select-none ${className}`}>
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
      >
        <path
          d="M4 3L19.5 11.2L12.6 13.4L10.2 20.5L4 3Z"
          fill={color}
          stroke="#04130c"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
      {label ? (
        <span
          className="mt-3.5 -ml-1 rounded-full border border-black/20 px-2 py-0.5 text-[11px] font-semibold leading-none shadow-md"
          style={{ backgroundColor: color, color: '#04130c' }}
        >
          {label}
        </span>
      ) : null}
    </div>
  );
}

export function CursorDemo() {
  return (
    <div className="flex items-center justify-center rounded-xl border border-neutral-800 bg-neutral-950 p-6">
      <IllustrationCursor label="Aivis" />
    </div>
  );
}
