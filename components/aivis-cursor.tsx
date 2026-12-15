"use client"

/**
 * Aivis Cursor — Animated cursor component for browser agent actions
 * Shows where Aivis is clicking/typing in real-time
 */

import React, { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'motion/react'
import { cn } from '@/lib/utils'

interface AivisCursorProps {
  x?: number
  y?: number
  clicking?: boolean
  typing?: boolean
  visible?: boolean
  label?: string
  className?: string
}

export function AivisCursor({
  x = 0,
  y = 0,
  clicking = false,
  typing = false,
  visible = true,
  label = "Aivis",
  className,
}: AivisCursorProps) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!mounted || !visible) return null

  return (
    <AnimatePresence>
      <motion.div
        className={cn(
          "fixed pointer-events-none z-[9999] select-none",
          className
        )}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{
          opacity: 1,
          scale: clicking ? 1.2 : 1,
          x: x - 20,
          y: y - 20,
        }}
        exit={{ opacity: 0, scale: 0.8 }}
        transition={{
          type: "spring",
          stiffness: 500,
          damping: 30,
          mass: 0.5,
        }}
      >
        {/* Cursor pointer */}
        <div className="relative">
          {/* Main cursor arrow */}
          <svg
            width="32"
            height="32"
            viewBox="0 0 32 32"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="drop-shadow-lg"
          >
            {/* Outer glow */}
            <path
              d="M10 6 L10 24 L14 20 L17 27 L20 26 L17 19 L23 19 L10 6Z"
              fill="#22c55e"
              opacity="0.3"
              filter="blur(2px)"
            />
            {/* Main arrow */}
            <path
              d="M10 6 L10 24 L14 20 L17 27 L20 26 L17 19 L23 19 L10 6Z"
              fill="#22c55e"
              stroke="#000"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>

          {/* Click ripple effect */}
          {clicking && (
            <motion.div
              className="absolute top-0 left-0 w-8 h-8 rounded-full border-2 border-green-500"
              initial={{ scale: 0.5, opacity: 1 }}
              animate={{ scale: 2, opacity: 0 }}
              transition={{ duration: 0.5 }}
            />
          )}

          {/* Typing indicator */}
          {typing && (
            <motion.div
              className="absolute top-0 left-0 w-2 h-2 rounded-full bg-green-500"
              animate={{ scale: [1, 1.5, 1] }}
              transition={{ duration: 0.8, repeat: Infinity }}
            />
          )}
        </div>

        {/* Label with name */}
        <motion.div
          className="absolute top-8 left-8 px-3 py-1.5 rounded-lg bg-green-500 text-white text-sm font-medium shadow-lg whitespace-nowrap"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-white animate-pulse" />
            {label}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}

/**
 * Browser overlay cursor injection script
 * Injects a minimal cursor overlay into controlled browser pages
 */
export const BROWSER_CURSOR_INJECTION_SCRIPT = `
(function() {
  if (window.__aivisCursorInjected) return;
  window.__aivisCursorInjected = true;

  // Create shadow DOM container
  const overlay = document.createElement('div');
  overlay.id = 'aivis-cursor-overlay';
  const shadow = overlay.attachShadow({ mode: 'open' });

  // Styles
  const style = document.createElement('style');
  style.textContent = \`
    :host {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 2147483647;
    }
    #aivis-cursor {
      position: absolute;
      transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
      pointer-events: none;
    }
    .cursor-arrow {
      width: 32px;
      height: 32px;
      filter: drop-shadow(0 2px 4px rgba(0,0,0,0.3));
    }
    .cursor-label {
      position: absolute;
      top: 32px;
      left: 32px;
      background: #22c55e;
      color: white;
      padding: 6px 12px;
      border-radius: 8px;
      font-size: 14px;
      font-family: system-ui, -apple-system, sans-serif;
      font-weight: 500;
      white-space: nowrap;
      box-shadow: 0 4px 6px rgba(0,0,0,0.2);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .cursor-dot {
      width: 8px;
      height: 8px;
      background: white;
      border-radius: 50%;
      animation: pulse 1.5s ease-in-out infinite;
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.6; transform: scale(0.8); }
    }
    @keyframes clickPulse {
      0% { transform: scale(1); opacity: 1; }
      100% { transform: scale(2.5); opacity: 0; }
    }
    .clicking .click-ripple {
      position: absolute;
      top: 0;
      left: 0;
      width: 32px;
      height: 32px;
      border: 2px solid #22c55e;
      border-radius: 50%;
      animation: clickPulse 0.5s ease-out;
    }
    @media (prefers-reduced-motion: reduce) {
      #aivis-cursor { transition: none; }
      .cursor-dot { animation: none; }
      .click-ripple { animation: none; }
    }
  \`;

  // Cursor HTML
  const cursor = document.createElement('div');
  cursor.id = 'aivis-cursor';
  cursor.innerHTML = \`
    <svg class="cursor-arrow" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M10 6 L10 24 L14 20 L17 27 L20 26 L17 19 L23 19 L10 6Z" 
            fill="#22c55e" 
            stroke="#000" 
            stroke-width="1.5" 
            stroke-linejoin="round" />
    </svg>
    <div class="cursor-label">
      <div class="cursor-dot"></div>
      Aivis
    </div>
  \`;

  shadow.appendChild(style);
  shadow.appendChild(cursor);
  document.body.appendChild(overlay);

  // API for controlling the cursor
  window.__aivisCursor = {
    moveTo(x, y) {
      cursor.style.left = x + 'px';
      cursor.style.top = y + 'px';
    },
    click() {
      cursor.classList.add('clicking');
      const ripple = document.createElement('div');
      ripple.className = 'click-ripple';
      cursor.appendChild(ripple);
      setTimeout(() => {
        cursor.classList.remove('clicking');
        ripple.remove();
      }, 500);
    },
    hide() {
      overlay.style.display = 'none';
    },
    show() {
      overlay.style.display = 'block';
    }
  };

  console.log('[Aivis] Cursor overlay injected');
})();
`;
