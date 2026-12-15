import { SEARCH_LIMITS } from './config';
import type { SearchIntent, SearchResult } from './types';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'ref',
  'si',
]);

const AUTHORITATIVE_DOMAINS = [
  'wikipedia.org',
  'github.com',
  'stackoverflow.com',
  'arxiv.org',
  'reuters.com',
  'apnews.com',
  'bbc.com',
  'nature.com',
  'mozilla.org',
  'react.dev',
  'python.org',
  'youtube.com',
];

const SPAM_DOMAINS = ['pinterest.com', 'quora-clone.example', 'spam-seo.example'];

export function normalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    for (const key of Array.from(u.searchParams.keys())) {
      if (TRACKING_PARAMS.has(key.toLowerCase())) {
        u.searchParams.delete(key);
      }
    }
    // Normalize AMP variants
    if (u.pathname.endsWith('/amp') || u.pathname.endsWith('/amp/')) {
      u.pathname = u.pathname.replace(/\/amp\/?$/, '');
    }
    const str = u.toString();
    return str.length > 10 && str.endsWith('/') ? str.slice(0, -1) : str;
  } catch {
    return rawUrl.trim();
  }
}

function titleFingerprint(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\u0B80-\u0BFF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function mergeDedupeAndRank(
  listsByProvider: Array<{ providerId: string; results: SearchResult[] }>,
  query: string,
  intent: SearchIntent,
  topN: number = SEARCH_LIMITS.DEFAULT_TOP_RESULTS
): SearchResult[] {
  const byCanonical = new Map<string, SearchResult & { rrfScore: number }>();
  const seenTitles = new Map<string, string>();
  const queryTerms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);

  for (const { providerId, results } of listsByProvider) {
    results.forEach((item, idx) => {
      const canonical = normalizeUrl(item.url);
      const rrf = 1 / (60 + idx + 1);
      const fp = titleFingerprint(item.title);
      const existingKey = byCanonical.has(canonical) ? canonical : seenTitles.get(fp);

      if (existingKey && byCanonical.has(existingKey)) {
        const existing = byCanonical.get(existingKey)!;
        existing.rrfScore += rrf;
        if (!existing.providers?.includes(providerId)) {
          existing.providers = [...(existing.providers || []), providerId];
        }
        if ((!existing.snippet || existing.snippet.length < item.snippet.length) && item.snippet) {
          existing.snippet = item.snippet;
        }
        return;
      }

      if (fp) seenTitles.set(fp, canonical);
      byCanonical.set(canonical, {
        ...item,
        canonicalUrl: canonical,
        providers: [providerId],
        rrfScore: rrf,
      });
    });
  }

  const scored = Array.from(byCanonical.values()).map((item) => {
    let score = item.rrfScore;
    const domain = item.domain || '';
    const lowerTitle = item.title.toLowerCase();

    // Title term match boost
    const matchedTerms = queryTerms.filter((t) => lowerTitle.includes(t)).length;
    score += matchedTerms * 0.008;

    // Authority boost
    if (AUTHORITATIVE_DOMAINS.some((d) => domain.endsWith(d))) {
      score += 0.012;
    }

    // Recency boost for news
    if (intent === 'news' && item.publishedAt) {
      const ts = Date.parse(item.publishedAt);
      if (!Number.isNaN(ts)) {
        const ageHours = (Date.now() - ts) / 3_600_000;
        if (ageHours < 48) score += 0.018;
        else if (ageHours < 168) score += 0.008;
      }
    }

    // Spam penalty
    if (SPAM_DOMAINS.some((d) => domain.endsWith(d))) {
      score -= 0.025;
    }

    return { ...item, score: Number(score.toFixed(5)) };
  });

  scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

  // Cap results per domain
  const domainCounts = new Map<string, number>();
  const finalResults: SearchResult[] = [];
  for (const item of scored) {
    const dom = item.domain || 'unknown';
    const count = domainCounts.get(dom) || 0;
    if (count >= SEARCH_LIMITS.MAX_PER_DOMAIN) continue;
    domainCounts.set(dom, count + 1);
    finalResults.push(item);
    if (finalResults.length >= topN) break;
  }

  return finalResults;
}
