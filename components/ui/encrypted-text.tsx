import React, { useEffect, useState, useRef } from "react";
import { cx } from "@/utils/cx";

export interface EncryptedTextProps {
  text: string;
  className?: string;
  encryptedClassName?: string;
  revealedClassName?: string;
  revealDelayMs?: number;
  flipDelayMs?: number;
  charset?: string;
  trigger?: any;
  animateOnHover?: boolean;
}

const DEFAULT_CHARSET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+-=[]{}|;:,.<>?";

export const EncryptedText: React.FC<EncryptedTextProps> = ({
  text,
  className,
  encryptedClassName = "text-neutral-500",
  revealedClassName = "dark:text-white text-black",
  revealDelayMs = 50,
  flipDelayMs = 40,
  charset = DEFAULT_CHARSET,
  trigger,
  animateOnHover = true,
}) => {
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [scrambled, setScrambled] = useState<string[]>(() =>
    text.split("").map((c) => (c === " " ? " " : getRandomChar(charset)))
  );

  const isAnimatingRef = useRef(false);
  const animationFrameRef = useRef<number | null>(null);

  function getRandomChar(chars: string) {
    return chars[Math.floor(Math.random() * chars.length)];
  }

  const startAnimation = () => {
    setRevealedCount(0);
    isAnimatingRef.current = true;

    const startTime = performance.now();
    let lastFlipTime = startTime;

    const animate = (now: number) => {
      // Calculate how many characters to reveal based on elapsed time
      const elapsed = now - startTime;
      const count = Math.min(Math.floor(elapsed / revealDelayMs), text.length);
      setRevealedCount(count);

      // Randomize unrevealed characters every flipDelayMs
      if (now - lastFlipTime >= flipDelayMs) {
        lastFlipTime = now;
        setScrambled((prev) =>
          text.split("").map((char, idx) => {
            if (char === " ") return " ";
            if (idx < count) return char;
            return getRandomChar(charset);
          })
        );
      }

      if (count < text.length) {
        animationFrameRef.current = requestAnimationFrame(animate);
      } else {
        isAnimatingRef.current = false;
        setRevealedCount(text.length);
        setScrambled(text.split(""));
      }
    };

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    animationFrameRef.current = requestAnimationFrame(animate);
  };

  // Trigger animation on mount, text change, or trigger prop change
  useEffect(() => {
    startAnimation();
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [text, trigger]);

  const handleMouseEnter = () => {
    if (animateOnHover && !isAnimatingRef.current) {
      startAnimation();
    }
  };

  return (
    <span
      className={cx("inline-block font-mono tracking-tight select-none", className)}
      onMouseEnter={handleMouseEnter}
    >
      {text.split("").map((char, index) => {
        const isRevealed = index < revealedCount;
        const displayChar = isRevealed ? char : scrambled[index] || char;

        return (
          <span
            key={index}
            className={cx(
              "transition-colors duration-150 inline-block",
              isRevealed ? revealedClassName : encryptedClassName
            )}
          >
            {char === " " ? "\u00A0" : displayChar}
          </span>
        );
      })}
    </span>
  );
};

export default EncryptedText;
