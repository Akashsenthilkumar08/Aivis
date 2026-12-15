"use client";

import React from "react";
import { cn } from "../../lib/utils";

type TColorProp = string | string[];

interface ShineBorderProps {
  borderRadius?: number;
  borderWidth?: number;
  duration?: number;
  color?: TColorProp;
  className?: string;
  children?: React.ReactNode;
}

/**
 * @name Shine Border
 * @description Animated background border effect component with configurable radius, width, duration, and colors.
 */
export function ShineBorder({
  borderRadius = 8,
  borderWidth = 1,
  duration = 14,
  color = "#000000",
  className,
  children,
}: ShineBorderProps) {
  const colorList = Array.isArray(color) ? color.join(",") : color;

  return (
    <div
      style={
        {
          "--border-radius": `${borderRadius}px`,
        } as React.CSSProperties
      }
      className={cn(
        "relative min-h-[60px] w-fit min-w-[300px] place-items-center rounded-[var(--border-radius)] bg-white p-3 text-black dark:bg-black dark:text-white",
        className
      )}
    >
      <div
        aria-hidden="true"
        style={
          {
            "--border-width": `${borderWidth}px`,
            "--border-radius": `${borderRadius}px`,
            "--duration": `${duration}s`,
            "--background-radial-gradient": `radial-gradient(transparent, transparent, ${colorList}, transparent, transparent)`,
          } as React.CSSProperties
        }
        className="shine-border-ring pointer-events-none absolute inset-0 rounded-[var(--border-radius)]"
      />
      {children}
    </div>
  );
}
