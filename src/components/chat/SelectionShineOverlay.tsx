"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { ShineBorder } from "../ui/shine-border";

interface SelectionRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface SelectionShineOverlayProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export const SelectionShineOverlay: React.FC<SelectionShineOverlayProps> = ({
  containerRef,
}) => {
  const [rect, setRect] = useState<SelectionRect | null>(null);
  const [copiedFlash, setCopiedFlash] = useState(false);
  const flashTimerRef = useRef<number | null>(null);

  const measureSelection = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      setRect(null);
      return;
    }

    const activeEl = document.activeElement;
    if (
      activeEl &&
      (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")
    ) {
      setRect(null);
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setRect(null);
      return;
    }

    if (!sel.toString().trim()) {
      setRect(null);
      return;
    }

    const range = sel.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) {
      setRect(null);
      return;
    }

    const rawRect = range.getBoundingClientRect();
    const bounds = container.getBoundingClientRect();

    // Hide if scrolled completely out of the visible scroll container
    if (
      rawRect.width <= 0 ||
      rawRect.height <= 0 ||
      rawRect.bottom < bounds.top ||
      rawRect.top > bounds.bottom
    ) {
      setRect(null);
      return;
    }

    const clippedTop = Math.max(rawRect.top, bounds.top);
    const clippedBottom = Math.min(rawRect.bottom, bounds.bottom);
    const clippedHeight = clippedBottom - clippedTop;

    if (clippedHeight <= 2) {
      setRect(null);
      return;
    }

    setRect({
      top: clippedTop,
      left: rawRect.left,
      width: rawRect.width,
      height: clippedHeight,
    });
  }, [containerRef]);

  useEffect(() => {
    const handleSelectionChange = () => {
      measureSelection();
    };

    const handleCopy = () => {
      const container = containerRef.current;
      const sel = window.getSelection();
      if (!container || !sel || sel.isCollapsed || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      if (!container.contains(range.commonAncestorContainer)) return;

      measureSelection();
      setCopiedFlash(true);
      if (flashTimerRef.current) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setCopiedFlash(false);
      }, 1400);
    };

    const container = containerRef.current;
    document.addEventListener("selectionchange", handleSelectionChange);
    document.addEventListener("copy", handleCopy);
    window.addEventListener("resize", handleSelectionChange);
    container?.addEventListener("scroll", handleSelectionChange, { passive: true });

    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
      document.removeEventListener("copy", handleCopy);
      window.removeEventListener("resize", handleSelectionChange);
      container?.removeEventListener("scroll", handleSelectionChange);
      if (flashTimerRef.current) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, [containerRef, measureSelection]);

  if (!rect) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        top: `${rect.top - 3}px`,
        left: `${rect.left - 5}px`,
        width: `${rect.width + 10}px`,
        height: `${rect.height + 6}px`,
      }}
      className="pointer-events-none fixed z-30 transition-[opacity] duration-150"
    >
      <ShineBorder
        borderRadius={6}
        borderWidth={copiedFlash ? 2 : 1.5}
        duration={copiedFlash ? 2 : 5}
        color={["#A07CFE", "#FE8FB5", "#FFBE7B"]}
        className="!min-h-0 !min-w-0 !w-full !h-full !p-0 !bg-transparent !text-inherit"
      />

      {copiedFlash && (
        <div className="absolute -top-7 right-0">
          <ShineBorder
            borderRadius={6}
            borderWidth={1}
            duration={2}
            color={["#A07CFE", "#FE8FB5", "#FFBE7B"]}
            className="!min-h-0 !min-w-0 !px-2 !py-0.5 !bg-[var(--surface)] !text-[var(--text)] shadow-[var(--shadow-popover)]"
          >
            <span className="inline-flex items-center gap-1 font-mono-code text-[11px] font-medium">
              <Check className="size-3 text-[var(--signal)]" />
              Copied
            </span>
          </ShineBorder>
        </div>
      )}
    </div>
  );
};
