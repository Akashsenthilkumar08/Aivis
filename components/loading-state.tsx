"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { TextShimmer } from "@/components/ui/shimmer-text";

export type GenerationLoaderVariant = "dots" | "squares" | "rounded";

export interface GenerationLoaderProps
  extends Omit<ComponentProps<"div">, "children"> {
  label: string;
  tick: number;
  variant?: GenerationLoaderVariant;
}

/**
 * Ink & Signal node-pulse loader:
 * Three nodes connected by thin lines that light up in sequence using --signal.
 */
export function GenerationLoader({
  label,
  tick,
  className,
  ...props
}: GenerationLoaderProps) {
  const activeIndex = Math.floor(tick / 2) % 3;

  return (
    <div
      data-slot="generation-loader"
      className={cn("inline-flex items-center gap-2.5", className)}
      {...props}
    >
      {/* Animated 3-node signal pulse (hidden under prefers-reduced-motion) */}
      <svg
        width="34"
        height="14"
        viewBox="0 0 34 14"
        fill="none"
        aria-hidden="true"
        className="shrink-0 motion-reduce:hidden"
      >
        <line
          x1="5"
          y1="7"
          x2="17"
          y2="7"
          stroke={activeIndex >= 1 ? "var(--signal)" : "var(--border-strong)"}
          strokeOpacity={activeIndex === 1 ? 0.85 : 0.4}
          strokeWidth="1.25"
          className="transition-colors duration-150"
        />
        <line
          x1="17"
          y1="7"
          x2="29"
          y2="7"
          stroke={activeIndex === 2 ? "var(--signal)" : "var(--border-strong)"}
          strokeOpacity={activeIndex === 2 ? 0.85 : 0.4}
          strokeWidth="1.25"
          className="transition-colors duration-150"
        />
        {[5, 17, 29].map((cx, idx) => {
          const isActive = idx === activeIndex;
          return (
            <circle
              key={cx}
              cx={cx}
              cy="7"
              r={isActive ? 3 : 2.25}
              fill={isActive ? "var(--signal)" : "var(--muted)"}
              fillOpacity={isActive ? 1 : 0.35}
              className="transition-all duration-150"
            />
          );
        })}
      </svg>

      {/* Reduced motion fallback: static signal node */}
      <span
        aria-hidden="true"
        className="hidden size-2 rounded-full bg-[var(--signal)] motion-reduce:inline-block"
      />

      <TextShimmer as="span" className="font-mono-code text-[13px] font-medium">
        {label}
      </TextShimmer>
    </div>
  );
}
