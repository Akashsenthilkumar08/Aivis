import React from 'react';

export interface SquigglyArrowProps {
  variant?: 'wavy' | 'bouncy' | 'smooth';
  direction?: 'right' | 'left' | 'down' | 'up';
  width?: number;
  height?: number;
  strokeWidth?: number;
  className?: string;
}

export function SquigglyArrow({
  variant = 'wavy',
  direction = 'right',
  width = 120,
  height = 48,
  strokeWidth = 2.5,
  className = '',
}: SquigglyArrowProps) {
  const rotation =
    direction === 'right'
      ? 0
      : direction === 'down'
        ? 90
        : direction === 'left'
          ? 180
          : -90;

  const pathData =
    variant === 'bouncy'
      ? 'M 8 24 Q 24 6, 40 24 T 72 24 T 104 24'
      : variant === 'smooth'
        ? 'M 8 24 C 30 10, 50 38, 72 24 C 86 15, 96 24, 104 24'
        : 'M 8 24 Q 18 14, 28 24 T 48 24 T 68 24 T 88 24 T 104 24';

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 120 48"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ transform: `rotate(${rotation}deg)` }}
    >
      <path
        d={pathData}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 96 16 L 108 24 L 96 32"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default SquigglyArrow;
