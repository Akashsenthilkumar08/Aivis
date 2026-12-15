import type { SearchIntent, SearchLanguage } from './types';

export interface QueryPlan {
  originalQuery: string;
  normalizedQuery: string;
  language: SearchLanguage;
  intent: SearchIntent;
  queries: string[];
  providerIds: string[];
}

const TAMIL_REGEX = /[\u0B80-\u0BFF]/;

/**
 * Clean voice-transcript artifacts (stray repeated whitespace, filler words).
 */
export function normalizeVoiceQuery(raw: string): string {
  return String(raw || '')
    .replace(/\s+/g, ' ')
    .replace(/^(please|hey aivis|aivis|can you|could you|search for|look up|find)\s+/i, '')
    .trim();
}

export function detectLanguage(query: string): SearchLanguage {
  const hasTamil = TAMIL_REGEX.test(query);
  const hasLatin = /[a-zA-Z]/.test(query);
  if (hasTamil && hasLatin) return 'mixed';
  if (hasTamil) return 'ta';
  // Common Tanglish markers
  if (/\b(enna|epdi|eppadi|puthiya|thalaimurai|padam|paattu|vanakkam)\b/i.test(query)) {
    return 'mixed';
  }
  return 'en';
}

export function detectIntent(query: string): SearchIntent {
  const q = query.toLowerCase();
  if (/\b(youtube|video|watch|trailer|song|play|podcast)\b/i.test(q)) return 'video';
  if (/\b(latest|news|today|breaking|yesterday|recent|score|won|match|update)\b/i.test(q)) return 'news';
  if (/\b(code|error|bug|typescript|python|react|github|npm|api|how to fix|stack overflow)\b/i.test(q)) return 'code';
  if (/\b(paper|arxiv|study|journal|research|theorem|citation|doi)\b/i.test(q)) return 'academic';
  if (/\b(buy|price|under\s+\d+|best\s+laptop|best\s+phone|review|amazon|flipkart)\b/i.test(q)) return 'shopping';
  if (/\b(near me|restaurant|hotel|weather in|directions)\b/i.test(q)) return 'local';
  if (/\b(what is|define|meaning of|who is|biography)\b/i.test(q)) return 'definition';
  return 'general';
}

export function selectProvidersForIntent(intent: SearchIntent): string[] {
  const generalWeb = ['tavily', 'brave', 'exa', 'serper', 'searxng', 'duckduckgo'];
  switch (intent) {
    case 'video':
      return ['youtube', ...generalWeb, 'reddit'];
    case 'news':
      return ['google_news', ...generalWeb, 'reddit', 'hackernews'];
    case 'code':
      return ['github', 'stackexchange', 'hackernews', ...generalWeb];
    case 'academic':
      return ['arxiv', 'wikipedia', ...generalWeb];
    case 'definition':
      return ['wikipedia', ...generalWeb];
    case 'shopping':
      return [...generalWeb, 'reddit', 'youtube'];
    default:
      return [...generalWeb, 'wikipedia', 'google_news', 'reddit', 'hackernews'];
  }
}

export function buildQueryPlan(rawQuery: string): QueryPlan {
  const normalizedQuery = normalizeVoiceQuery(rawQuery) || rawQuery.trim();
  const language = detectLanguage(normalizedQuery);
  const intent = detectIntent(normalizedQuery);
  const queries: string[] = [normalizedQuery];

  const hasTamil = TAMIL_REGEX.test(normalizedQuery);
  if (hasTamil) {
    // Keep original Tamil phrase quoted + strip non-ASCII for English-language coverage
    queries.push(`"${normalizedQuery}"`);
    const asciiPart = normalizedQuery.replace(/[\u0B80-\u0BFF]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (asciiPart.length >= 3) {
      queries.push(asciiPart);
    }
  }

  if (intent === 'news' && !/\b20\d{2}\b/.test(normalizedQuery)) {
    queries.push(`${normalizedQuery} ${new Date().getFullYear()}`);
  }

  const dedupedQueries = Array.from(new Set(queries.filter(Boolean))).slice(0, 4);
  return {
    originalQuery: rawQuery,
    normalizedQuery,
    language,
    intent,
    queries: dedupedQueries,
    providerIds: selectProvidersForIntent(intent),
  };
}
