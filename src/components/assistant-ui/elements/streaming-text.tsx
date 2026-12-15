import React, { useMemo } from 'react';

export interface Segment {
  text: string;
}

export interface StreamingTextProps {
  /**
   * Text segments to display. Usually an array with the current text chunks.
   */
  segments: Segment[];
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
  segments,
  count,
  streaming = false,
  className = '',
  cursor,
}) => {
  // Combine all segments into full text
  const fullText = useMemo(() => {
    return segments.map((s) => s.text).join('');
  }, [segments]);

  // Split into words while preserving whitespace
  const words = useMemo(() => {
    if (!fullText) return [];
    // Match words and following spaces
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
        const isRecent = streaming && index >= visibleWords.length - 3;
        return (
          <span
            key={index}
            className={`transition-colors duration-200 ${
              isRecent
                ? 'text-indigo-200/90 font-medium'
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

