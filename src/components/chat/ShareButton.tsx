import React from "react";
import { Share } from "lucide-react";

export interface ShareButtonProps {
  onClick: () => void;
  visible: boolean;
  className?: string;
}

export function ShareButton({ onClick, visible, className = "" }: ShareButtonProps) {
  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Share chat"
      title="Share chat"
      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[var(--radius-sm)] text-[13px] font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--signal)] ${className}`}
    >
      <Share className="h-4 w-4 shrink-0" strokeWidth={1.75} />
      <span className="hidden sm:inline">Share</span>
    </button>
  );
}

export default ShareButton;
