/**
 * Grapheme-safe string splitting using Intl.Segmenter so Tamil, Hindi,
 * emoji, and combining characters never split mid-cluster during typing.
 */
export function splitGraphemes(text: string): string[] {
  const input = String(text || '');
  if (!input) return [];

  const Seg = (Intl as unknown as {
    Segmenter?: new (
      locale?: string,
      opts?: { granularity: 'grapheme' | 'word' | 'sentence' }
    ) => { segment: (s: string) => Iterable<{ segment: string }> };
  }).Segmenter;

  if (typeof Seg === 'function') {
    const segmenter = new Seg(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(input), (s) => s.segment);
  }

  return Array.from(input);
}
