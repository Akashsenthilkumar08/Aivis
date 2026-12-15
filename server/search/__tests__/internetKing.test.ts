import assert from 'node:assert/strict';
import { buildQueryPlan, normalizeVoiceQuery } from '../queryPlanner';
import { mergeDedupeAndRank, normalizeUrl } from '../ranker';
import { runInternetKingSearch } from '../internetKing';
import type { SearchProvider } from '../types';
import { splitGraphemes } from '../../../src/live/grapheme';

async function runTests() {
  // 1. URL normalization
  assert.equal(
    normalizeUrl('https://example.com/news/post/?utm_source=twitter&fbclid=123#top'),
    'https://example.com/news/post'
  );
  assert.equal(
    normalizeUrl('https://example.com/article/amp/'),
    'https://example.com/article'
  );

  // 2. Voice transcript normalizer & query rewriting (English, Tamil, mixed)
  assert.equal(normalizeVoiceQuery('search for   Madan   Gowri latest video'), 'Madan Gowri latest video');

  const enPlan = buildQueryPlan('latest news about AI');
  assert.equal(enPlan.language, 'en');
  assert.equal(enPlan.intent, 'news');
  assert.ok(enPlan.queries.some((q) => q.includes(String(new Date().getFullYear()))));

  const taPlan = buildQueryPlan('புதிய தலைமுறை latest news');
  assert.equal(taPlan.language, 'mixed');
  assert.ok(taPlan.queries.some((q) => q.includes('புதிய தலைமுறை')));
  assert.ok(taPlan.queries.some((q) => q.includes('latest news')));

  // 3. Dedupe + Reciprocal Rank Fusion
  const ranked = mergeDedupeAndRank(
    [
      {
        providerId: 'tavily',
        results: [
          {
            title: 'Alpha Post',
            url: 'https://example.com/alpha?utm_medium=social',
            snippet: 'Short',
            source: 'Tavily',
            sourceType: 'web',
            domain: 'example.com',
          },
        ],
      },
      {
        providerId: 'brave',
        results: [
          {
            title: 'Alpha Post',
            url: 'https://example.com/alpha/',
            snippet: 'Longer informative snippet from Brave',
            source: 'Brave',
            sourceType: 'web',
            domain: 'example.com',
          },
          {
            title: 'Beta Docs',
            url: 'https://github.com/org/repo',
            snippet: 'GitHub repository',
            source: 'GitHub',
            sourceType: 'code',
            domain: 'github.com',
          },
        ],
      },
    ],
    'alpha',
    'general'
  );
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].canonicalUrl, 'https://example.com/alpha');
  assert.deepEqual(ranked[0].providers, ['tavily', 'brave']);

  // 4. Grapheme-safe splitting (Tamil + emoji)
  const tamilGraphemes = splitGraphemes('புதிய');
  assert.equal(tamilGraphemes.length, 3); // பு, தி, ய
  assert.equal(splitGraphemes('🔥🚀').length, 2);

  // 5. Stream chunk concatenation (preserving spaces)
  const chunks = ['Hello', ' world', ' from', ' Internet King'];
  const joined = chunks.reduce((acc, c) => acc + c, '');
  assert.equal(joined, 'Hello world from Internet King');

  // 6. Integration test with mocked providers (1 slow, 1 failing, 1 returning duplicates)
  const slowProvider: SearchProvider = {
    config: {
      id: 'tavily',
      label: 'Slow Mock',
      sourceType: 'web',
      enabled: true,
      timeoutMs: 200,
      maxResults: 5,
      rateLimitPerMin: 60,
    },
    isConfigured: () => true,
    async search() {
      await new Promise((r) => setTimeout(r, 80));
      return [
        {
          title: 'Mock Result One',
          url: 'https://en.wikipedia.org/wiki/Mock_Test',
          snippet: 'Wikipedia mock snippet',
          source: 'Slow Mock',
          sourceType: 'web',
          domain: 'en.wikipedia.org',
        },
      ];
    },
  };

  const failingProvider: SearchProvider = {
    config: {
      id: 'brave',
      label: 'Failing Mock',
      sourceType: 'web',
      enabled: true,
      timeoutMs: 200,
      maxResults: 5,
      rateLimitPerMin: 60,
    },
    isConfigured: () => true,
    async search() {
      throw new Error('Simulated provider outage');
    },
  };

  const dupProvider: SearchProvider = {
    config: {
      id: 'duckduckgo',
      label: 'Dup Mock',
      sourceType: 'web',
      enabled: true,
      timeoutMs: 200,
      maxResults: 5,
      rateLimitPerMin: 60,
    },
    isConfigured: () => true,
    async search() {
      return [
        {
          title: 'Mock Result One',
          url: 'https://en.wikipedia.org/wiki/Mock_Test?utm_source=ddg',
          snippet: 'Duplicate URL with tracking param',
          source: 'Dup Mock',
          sourceType: 'web',
          domain: 'en.wikipedia.org',
        },
      ];
    },
  };

  const ikRes = await runInternetKingSearch({
    query: 'mock integration test query',
    mode: 'fast',
    providers: [slowProvider, failingProvider, dupProvider],
  });

  assert.equal(ikRes.ok, true);
  assert.equal(ikRes.results.length, 1);
  assert.equal(ikRes.providers.find((p) => p.id === 'brave')?.status, 'failed');
  assert.equal(ikRes.providers.find((p) => p.id === 'tavily')?.status, 'ok');

  console.log('All Internet King unit & integration tests passed!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
