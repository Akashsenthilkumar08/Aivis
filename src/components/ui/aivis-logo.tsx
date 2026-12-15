import React from "react";

interface AivisLogoProps {
  className?: string;
  showWordmark?: boolean;
  size?: number;
}

/**
 * Original Ink & Signal mark: three nodes joined by thin lines (a mini tree) in --signal.
 */
export const AivisLogo: React.FC<AivisLogoProps> = ({
  className = "",
  showWordmark = true,
  size = 18,
}) => {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M12 5.5L6.5 17.5M12 5.5L17.5 17.5"
          stroke="var(--signal)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="12" cy="5.5" r="2.4" fill="var(--signal)" />
        <circle cx="6.5" cy="17.5" r="2.2" fill="var(--signal)" />
        <circle cx="17.5" cy="17.5" r="2.2" fill="var(--signal)" />
      </svg>
      {showWordmark && (
        <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[var(--text)]">
          Aivis
        </span>
      )}
    </span>
  );
};
