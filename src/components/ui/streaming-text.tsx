import React, { useMemo } from 'react';

export interface Segment {
  text: string;
}

export interface StreamingTextProps {
  /**
   * Direct text string to display (e.g. from progressive slicing).
   */
  text?: string;
  /**
   * Optional text segments to display.
   */
  segments?: Segment[];
  /**
   * Word or token count for progress-driven animation.
   */
  count?: number;
  /**
   * Whether the stream is actively generating.
   * When true, shows active token styling and the animated glowing cursor.
   */
  streaming?: boolean;
  /**
   * Optional custom styling class names.
   */
  className?: string;
  /**
   * Custom cursor element or null to hide.
   */
  cursor?: React.ReactNode;
}

export const StreamingText: React.FC<StreamingTextProps> = ({
  text,
  segments,
  count,
  streaming = false,
  className = '',
  cursor,
}) => {
  // Combine all segments or fallback to text prop
  const fullText = useMemo(() => {
    if (typeof text === 'string') return text;
    if (Array.isArray(segments)) return segments.map((s) => s.text).join('');
    return '';
  }, [text, segments]);

  // Split into words while preserving whitespace
  const words = useMemo(() => {
    if (!fullText) return [];
    return fullText.match(/\S+\s*|\s+/g) || [fullText];
  }, [fullText]);

  // Determine how many words to display based on count
  const visibleWords = useMemo(() => {
    if (typeof count === 'number' && count >= 0 && count < words.length) {
      return words.slice(0, count);
    }
    return words;
  }, [words, count]);

  const defaultCursor = null;

  return (
    <span className={`inline leading-relaxed ${className}`}>
      {visibleWords.map((word, index) => {
        const isRecent = streaming && index >= visibleWords.length - 2;
        return (
          <span
            key={index}
            className={`transition-colors duration-150 ${
              isRecent
                ? 'text-purple-200 font-medium'
                : 'text-inherit'
            }`}
          >
            {word}
          </span>
        );
      })}
      {streaming && (cursor !== undefined ? cursor : defaultCursor)}
    </span>
  );
};

export default StreamingText;

