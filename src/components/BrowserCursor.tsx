/**
 * BrowserCursor — animated cursor overlay for browser agent actions
 * Shows cursor position, hover targets, and smooth animations
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';

export interface CursorPosition {
  x: number;
  y: number;
  timestamp: number;
}

export interface CursorState {
  position: CursorPosition | null;
  isActive: boolean;
  targetLabel?: string;
  actionType?: 'click' | 'type' | 'hover' | 'scroll';
}

interface BrowserCursorProps {
  state: CursorState;
  scale?: number;
  viewportWidth?: number;
  viewportHeight?: number;
}

export const BrowserCursor: React.FC<BrowserCursorProps> = ({
  state,
  scale = 1,
  viewportWidth = 1280,
  viewportHeight = 720,
}) => {
  const [trail, setTrail] = useState<CursorPosition[]>([]);
  const trailRef = useRef<CursorPosition[]>([]);
  const animationFrameRef = useRef<number | null>(null);

  // Update trail on position change
  useEffect(() => {
    if (!state.position) {
      setTrail([]);
      trailRef.current = [];
      return;
    }

    const newTrail = [...trailRef.current, state.position];
    // Keep only last 8 positions for smooth trail
    const limited = newTrail.slice(-8);
    trailRef.current = limited;
    setTrail(limited);
  }, [state.position]);

  if (!state.position) return null;

  const scaledX = (state.position.x / viewportWidth) * 100;
  const scaledY = (state.position.y / viewportHeight) * 100;

  // Color based on action type
  const cursorColor =
    state.actionType === 'click'
      ? 'rgb(239, 68, 68)' // red
      : state.actionType === 'type'
        ? 'rgb(59, 130, 246)' // blue
        : state.actionType === 'scroll'
          ? 'rgb(168, 85, 247)' // purple
          : 'rgb(34, 197, 94)'; // green (hover/default)

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      <AnimatePresence>
        {/* Trail particles */}
        {trail.map((pos, i) => (
          <motion.div
            key={`trail-${pos.timestamp}`}
            initial={{ opacity: 1, scale: 1 }}
            animate={{ opacity: 0, scale: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}
            className="absolute rounded-full"
            style={{
              left: `${(pos.x / viewportWidth) * 100}%`,
              top: `${(pos.y / viewportHeight) * 100}%`,
              width: '8px',
              height: '8px',
              backgroundColor: cursorColor,
              opacity: (i + 1) / trail.length * 0.5,
              transform: 'translate(-50%, -50%)',
            }}
          />
        ))}

        {/* Main cursor indicator */}
        <motion.div
          key="cursor-main"
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.5, opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="absolute z-50"
          style={{
            left: `${scaledX}%`,
            top: `${scaledY}%`,
            transform: 'translate(-50%, -50%)',
          }}
        >
          {/* Outer pulse ring */}
          <motion.div
            animate={{
              scale: [1, 1.4],
              opacity: [0.6, 0],
            }}
            transition={{
              duration: 0.8,
              repeat: Infinity,
              repeatType: 'loop',
            }}
            className="absolute -inset-2 rounded-full border-2"
            style={{ borderColor: cursorColor }}
          />

          {/* Inner dot */}
          <div
            className="relative size-3 rounded-full shadow-lg"
            style={{ backgroundColor: cursorColor }}
          >
            <div
              className="absolute -inset-1 rounded-full opacity-30"
              style={{ backgroundColor: cursorColor, filter: 'blur(2px)' }}
            />
          </div>
        </motion.div>

        {/* Target label tooltip */}
        {state.targetLabel && (
          <motion.div
            key="cursor-label"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="absolute rounded-lg bg-black/80 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
            style={{
              left: `${scaledX}%`,
              top: `calc(${scaledY}% - 30px)`,
              transform: 'translateX(-50%)',
              pointerEvents: 'none',
              maxWidth: '200px',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {state.targetLabel}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
