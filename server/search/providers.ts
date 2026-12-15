import { SEARCH_LIMITS } from './config';
import type { SearchOptions, SearchProvider, SearchResult } from './types';

function getDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return '';
  }
}

function faviconFor(rawUrl: string): string | undefined {
  const domain = getDomain(rawUrl);
  return domain ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32` : undefined;
}

function withSignal(opts: SearchOptions, timeoutMs: number): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!opts.signal) return timeoutSignal;
  return AbortSignal.any([opts.signal, timeoutSignal]);
}

export const tavilyProvider: SearchProvider = {
  config: {
    id: 'tavily',
    label: 'Tavily Web',
    sourceType: 'web',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 8,
    rateLimitPerMin: 30,
    requiresKey: 'TAVILY_API_KEY',
  },
  isConfigured: () => Boolean(process.env.TAVILY_API_KEY?.trim()),
  async search(query, opts) {
    const key = process.env.TAVILY_API_KEY?.trim();
    if (!key) return [];
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: key,
        query,
        max_results: opts.maxResults ?? 8,
        topic: opts.intent === 'news' ? 'news' : 'general',
      }),
      signal: withSignal(opts, this.config.timeoutMs),
    });
    if (!res.ok) throw new Error(`Tavily HTTP ${res.status}`);
    const data = (await res.json()) as { results?: Array<{ title?: string; url?: string; content?: string; published_date?: string; score?: number }> };
    return (data.results || [])
      .filter((r) => r.url && r.title)
      .map((r) => ({
        title: String(r.title),
        url: String(r.url),
        snippet: String(r.content || '').slice(0, 320),
        source: 'Tavily Web',
        sourceType: opts.intent === 'news' ? 'news' : 'web',
        publishedAt: r.published_date,
        score: r.score,
        domain: getDomain(String(r.url)),
        favicon: faviconFor(String(r.url)),
      }));
  },
};

export const braveProvider: SearchProvider = {
  config: {
    id: 'brave',
    label: 'Brave Search',
    sourceType: 'web',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 8,
    rateLimitPerMin: 30,
    requiresKey: 'BRAVE_SEARCH_API_KEY',
  },
  isConfigured: () => Boolean(process.env.BRAVE_SEARCH_API_KEY?.trim()),
  async search(query, opts) {
    const key = process.env.BRAVE_SEARCH_API_KEY?.trim();
    if (!key) return [];
    const res = await fetch(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${opts.maxResults ?? 8}`,
      {
        headers: { Accept: 'application/json', 'X-Subscription-Token': key },
        signal: withSignal(opts, this.config.timeoutMs),
      }
    );
    if (!res.ok) throw new Error(`Brave HTTP ${res.status}`);
    const data = (await res.json()) as { web?: { results?: Array<{ title?: string; url?: string; description?: string; age?: string }> } };
    return (data.web?.results || [])
      .filter((r) => r.url && r.title)
      .map((r) => ({
        title: String(r.title),
        url: String(r.url),
        snippet: String(r.description || '').slice(0, 320),
        source: 'Brave Search',
        sourceType: 'web',
        publishedAt: r.age,
        domain: getDomain(String(r.url)),
        favicon: faviconFor(String(r.url)),
      }));
  },
};

export const exaProvider: SearchProvider = {
  config: {
    id: 'exa',
    label: 'Exa',
    sourceType: 'web',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 8,
    rateLimitPerMin: 20,
    requiresKey: 'EXA_API_KEY',
  },
  isConfigured: () => Boolean(process.env.EXA_API_KEY?.trim()),
  async search(query, opts) {
    const key = process.env.EXA_API_KEY?.trim();
    if (!key) return [];
    const res = await fetch('https://api.exa.ai/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key },
      body: JSON.stringify({ query, numResults: opts.maxResults ?? 8, type: 'auto' }),
      signal: withSignal(opts, this.config.timeoutMs),
    });
    if (!res.ok) throw new Error(`Exa HTTP ${res.status}`);
    const data = (await res.json()) as { results?: Array<{ title?: string; url?: string; text?: string; publishedDate?: string }> };
    return (data.results || [])
      .filter((r) => r.url && r.title)
      .map((r) => ({
        title: String(r.title),
        url: String(r.url),
        snippet: String(r.text || '').slice(0, 320),
        source: 'Exa',
        sourceType: 'web',
        publishedAt: r.publishedDate,
        domain: getDomain(String(r.url)),
        favicon: faviconFor(String(r.url)),
      }));
  },
};

export const serperProvider: SearchProvider = {
  config: {
    id: 'serper',
    label: 'Serper',
    sourceType: 'web',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 8,
    rateLimitPerMin: 30,
    requiresKey: 'SERPER_API_KEY',
  },
  isConfigured: () => Boolean(process.env.SERPER_API_KEY?.trim()),
  async search(query, opts) {
    const key = process.env.SERPER_API_KEY?.trim();
    if (!key) return [];
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-KEY': key },
      body: JSON.stringify({ q: query, num: opts.maxResults ?? 8 }),
      signal: withSignal(opts, this.config.timeoutMs),
    });
    if (!res.ok) throw new Error(`Serper HTTP ${res.status}`);
    const data = (await res.json()) as { organic?: Array<{ title?: string; link?: string; snippet?: string; date?: string }> };
    return (data.organic || [])
      .filter((r) => r.link && r.title)
      .map((r) => ({
        title: String(r.title),
        url: String(r.link),
        snippet: String(r.snippet || '').slice(0, 320),
        source: 'Serper',
        sourceType: 'web',
        publishedAt: r.date,
        domain: getDomain(String(r.link)),
        favicon: faviconFor(String(r.link)),
      }));
  },
};

export const searxngProvider: SearchProvider = {
  config: {
    id: 'searxng',
    label: 'SearXNG',
    sourceType: 'web',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 8,
    rateLimitPerMin: 30,
    requiresKey: 'SEARXNG_URL',
  },
  isConfigured: () => Boolean(process.env.SEARXNG_URL?.trim()),
  async search(query, opts) {
    const base = process.env.SEARXNG_URL?.trim().replace(/\/$/, '');
    if (!base) return [];
    const res = await fetch(`${base}/search?q=${encodeURIComponent(query)}&format=json`, {
      signal: withSignal(opts, this.config.timeoutMs),
    });
    if (!res.ok) throw new Error(`SearXNG HTTP ${res.status}`);
    const data = (await res.json()) as { results?: Array<{ title?: string; url?: string; content?: string; publishedDate?: string }> };
    return (data.results || [])
      .filter((r) => r.url && r.title)
      .slice(0, opts.maxResults ?? 8)
      .map((r) => ({
        title: String(r.title),
        url: String(r.url),
        snippet: String(r.content || '').slice(0, 320),
        source: 'SearXNG',
        sourceType: 'web',
        publishedAt: r.publishedDate,
        domain: getDomain(String(r.url)),
        favicon: faviconFor(String(r.url)),
      }));
  },
};

export const duckDuckGoHtmlProvider: SearchProvider = {
  config: {
    id: 'duckduckgo',
    label: 'DuckDuckGo Web',
    sourceType: 'web',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 8,
    rateLimitPerMin: 20,
  },
  isConfigured: () => true,
  async search(query, opts) {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: { 'User-Agent': SEARCH_LIMITS.USER_AGENT },
      signal: withSignal(opts, this.config.timeoutMs),
    });
    if (!res.ok) throw new Error(`DuckDuckGo HTTP ${res.status}`);
    const html = await res.text();
    const results: SearchResult[] = [];
    const linkRe = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = linkRe.exec(html)) !== null && results.length < (opts.maxResults ?? 8)) {
      let rawUrl = m[1];
      if (rawUrl.includes('uddg=')) {
        try {
          const u = new URL(rawUrl.startsWith('//') ? `https:${rawUrl}` : rawUrl);
          rawUrl = u.searchParams.get('uddg') || rawUrl;
        } catch {}
      }
      const title = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (rawUrl.startsWith('http') && title) {
        results.push({
          title,
          url: rawUrl,
          snippet: '',
          source: 'DuckDuckGo Web',
          sourceType: 'web',
          domain: getDomain(rawUrl),
          favicon: faviconFor(rawUrl),
        });
      }
    }
    return results;
  },
};

export const wikipediaProvider: SearchProvider = {
  config: {
    id: 'wikipedia',
    label: 'Wikipedia',
    sourceType: 'encyclopedia',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 4,
    rateLimitPerMin: 60,
  },
  isConfigured: () => true,
  async search(query, opts) {
    const langPrefix = opts.language === 'ta' ? 'ta' : 'en';
    const res = await fetch(
      `https://${langPrefix}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=${opts.maxResults ?? 4}`,
      {
        headers: { 'User-Agent': SEARCH_LIMITS.USER_AGENT },
        signal: withSignal(opts, this.config.timeoutMs),
      }
    );
    if (!res.ok) throw new Error(`Wikipedia HTTP ${res.status}`);
    const data = (await res.json()) as { query?: { search?: Array<{ title: string; snippet: string; timestamp?: string }> } };
    return (data.query?.search || []).map((item) => {
      const url = `https://${langPrefix}.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, '_'))}`;
      return {
        title: item.title,
        url,
        snippet: item.snippet.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
        source: 'Wikipedia',
        sourceType: 'encyclopedia',
        publishedAt: item.timestamp,
        domain: `${langPrefix}.wikipedia.org`,
        favicon: faviconFor(url),
      };
    });
  },
};

export const googleNewsRssProvider: SearchProvider = {
  config: {
    id: 'google_news',
    label: 'Google News',
    sourceType: 'news',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 6,
    rateLimitPerMin: 30,
  },
  isConfigured: () => true,
  async search(query, opts) {
    const hl = opts.language === 'ta' ? 'ta-IN&gl=IN&ceid=IN:ta' : 'en-US&gl=US&ceid=US:en';
    const res = await fetch(
      `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}`,
      {
        headers: { 'User-Agent': SEARCH_LIMITS.USER_AGENT },
        signal: withSignal(opts, this.config.timeoutMs),
      }
    );
    if (!res.ok) throw new Error(`Google News HTTP ${res.status}`);
    const xml = await res.text();
    const items: SearchResult[] = [];
    const itemRe = /<item>([\s\S]*?)<\/item>/gi;
    let m: RegExpExecArray | null;
    while ((m = itemRe.exec(xml)) !== null && items.length < (opts.maxResults ?? 6)) {
      const block = m[1];
      const title = block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i)?.[1]?.trim() || '';
      const link = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1]?.trim() || '';
      const pubDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1]?.trim();
      if (title && link) {
        items.push({
          title,
          url: link,
          snippet: '',
          source: 'Google News',
          sourceType: 'news',
          publishedAt: pubDate,
          domain: getDomain(link),
          favicon: faviconFor(link),
        });
      }
    }
    return items;
  },
};

export const youtubeSearchProvider: SearchProvider = {
  config: {
    id: 'youtube',
    label: 'YouTube',
    sourceType: 'video',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 5,
    rateLimitPerMin: 30,
  },
  isConfigured: () => true,
  async search(query, opts) {
    const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
      },
      signal: withSignal(opts, this.config.timeoutMs),
    });
    if (!res.ok) throw new Error(`YouTube HTTP ${res.status}`);
    const html = await res.text();
    const results: SearchResult[] = [];
    const seen = new Set<string>();
    const re = /"videoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})"[\s\S]{0,600}?"title":\{"runs":\[\{"text":"([^"]+)"/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null && results.length < (opts.maxResults ?? 5)) {
      const id = m[1];
      const title = m[2].replace(/\\u0026/g, '&').replace(/\\"/g, '"');
      if (!seen.has(id)) {
        seen.add(id);
        const url = `https://www.youtube.com/watch?v=${id}`;
        results.push({
          title,
          url,
          snippet: 'YouTube video',
          source: 'YouTube',
          sourceType: 'video',
          domain: 'youtube.com',
          favicon: faviconFor(url),
        });
      }
    }
    return results;
  },
};

export const hackerNewsProvider: SearchProvider = {
  config: {
    id: 'hackernews',
    label: 'Hacker News',
    sourceType: 'community',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 5,
    rateLimitPerMin: 60,
  },
  isConfigured: () => true,
  async search(query, opts) {
    const res = await fetch(
      `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=${opts.maxResults ?? 5}`,
      { signal: withSignal(opts, this.config.timeoutMs) }
    );
    if (!res.ok) throw new Error(`HN HTTP ${res.status}`);
    const data = (await res.json()) as { hits?: Array<{ title?: string; url?: string; objectID?: string; created_at?: string; points?: number }> };
    return (data.hits || [])
      .filter((h) => h.title)
      .map((h) => {
        const url = h.url || `https://news.ycombinator.com/item?id=${h.objectID}`;
        return {
          title: String(h.title),
          url,
          snippet: h.points ? `${h.points} points on Hacker News` : 'Hacker News discussion',
          source: 'Hacker News',
          sourceType: 'community',
          publishedAt: h.created_at,
          domain: getDomain(url),
          favicon: faviconFor(url),
        };
      });
  },
};

export const redditProvider: SearchProvider = {
  config: {
    id: 'reddit',
    label: 'Reddit',
    sourceType: 'community',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 5,
    rateLimitPerMin: 20,
  },
  isConfigured: () => true,
  async search(query, opts) {
    const res = await fetch(
      `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&limit=${opts.maxResults ?? 5}&sort=relevance`,
      {
        headers: { 'User-Agent': SEARCH_LIMITS.USER_AGENT },
        signal: withSignal(opts, this.config.timeoutMs),
      }
    );
    if (!res.ok) throw new Error(`Reddit HTTP ${res.status}`);
    const data = (await res.json()) as { data?: { children?: Array<{ data?: { title?: string; permalink?: string; selftext?: string; created_utc?: number } }> } };
    return (data.data?.children || [])
      .map((c) => c.data)
      .filter((d): d is NonNullable<typeof d> => Boolean(d?.title && d?.permalink))
      .map((d) => {
        const url = `https://www.reddit.com${d.permalink}`;
        return {
          title: String(d.title),
          url,
          snippet: String(d.selftext || '').slice(0, 260),
          source: 'Reddit',
          sourceType: 'community',
          publishedAt: d.created_utc ? new Date(d.created_utc * 1000).toISOString() : undefined,
          domain: 'reddit.com',
          favicon: faviconFor(url),
        };
      });
  },
};

export const githubProvider: SearchProvider = {
  config: {
    id: 'github',
    label: 'GitHub',
    sourceType: 'code',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 5,
    rateLimitPerMin: 10,
  },
  isConfigured: () => true,
  async search(query, opts) {
    const res = await fetch(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&per_page=${opts.maxResults ?? 5}`,
      {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': SEARCH_LIMITS.USER_AGENT },
        signal: withSignal(opts, this.config.timeoutMs),
      }
    );
    if (!res.ok) throw new Error(`GitHub HTTP ${res.status}`);
    const data = (await res.json()) as { items?: Array<{ full_name?: string; html_url?: string; description?: string; updated_at?: string; stargazers_count?: number }> };
    return (data.items || [])
      .filter((r) => r.html_url && r.full_name)
      .map((r) => ({
        title: String(r.full_name),
        url: String(r.html_url),
        snippet: `${r.description || ''} (★ ${r.stargazers_count ?? 0})`.trim(),
        source: 'GitHub',
        sourceType: 'code',
        publishedAt: r.updated_at,
        domain: 'github.com',
        favicon: faviconFor(String(r.html_url)),
      }));
  },
};

export const stackExchangeProvider: SearchProvider = {
  config: {
    id: 'stackexchange',
    label: 'Stack Overflow',
    sourceType: 'code',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 5,
    rateLimitPerMin: 30,
  },
  isConfigured: () => true,
  async search(query, opts) {
    const res = await fetch(
      `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(query)}&site=stackoverflow&pagesize=${opts.maxResults ?? 5}`,
      { signal: withSignal(opts, this.config.timeoutMs) }
    );
    if (!res.ok) throw new Error(`StackExchange HTTP ${res.status}`);
    const data = (await res.json()) as { items?: Array<{ title?: string; link?: string; score?: number; last_activity_date?: number }> };
    return (data.items || [])
      .filter((i) => i.link && i.title)
      .map((i) => ({
        title: String(i.title).replace(/&quot;/g, '"').replace(/&#39;/g, "'"),
        url: String(i.link),
        snippet: `Stack Overflow · Score ${i.score ?? 0}`,
        source: 'Stack Overflow',
        sourceType: 'code',
        publishedAt: i.last_activity_date ? new Date(i.last_activity_date * 1000).toISOString() : undefined,
        domain: 'stackoverflow.com',
        favicon: faviconFor(String(i.link)),
      }));
  },
};

export const arxivProvider: SearchProvider = {
  config: {
    id: 'arxiv',
    label: 'arXiv',
    sourceType: 'academic',
    enabled: true,
    timeoutMs: SEARCH_LIMITS.DEFAULT_PROVIDER_TIMEOUT_MS,
    maxResults: 5,
    rateLimitPerMin: 20,
  },
  isConfigured: () => true,
  async search(query, opts) {
    const res = await fetch(
      `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(query)}&start=0&max_results=${opts.maxResults ?? 5}`,
      { signal: withSignal(opts, this.config.timeoutMs) }
    );
    if (!res.ok) throw new Error(`arXiv HTTP ${res.status}`);
    const xml = await res.text();
    const entries: SearchResult[] = [];
    const entryRe = /<entry>([\s\S]*?)<\/entry>/gi;
    let m: RegExpExecArray | null;
    while ((m = entryRe.exec(xml)) !== null) {
      const block = m[1];
      const title = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim() || '';
      const url = block.match(/<id>([\s\S]*?)<\/id>/i)?.[1]?.trim() || '';
      const summary = block.match(/<summary>([\s\S]*?)<\/summary>/i)?.[1]?.replace(/\s+/g, ' ').trim() || '';
      const published = block.match(/<published>([\s\S]*?)<\/published>/i)?.[1]?.trim();
      if (title && url) {
        entries.push({
          title,
          url,
          snippet: summary.slice(0, 300),
          source: 'arXiv',
          sourceType: 'academic',
          publishedAt: published,
          domain: 'arxiv.org',
          favicon: faviconFor(url),
        });
      }
    }
    return entries;
  },
};

/**
 * Central provider registry — add new SearchProvider entries here.
 */
export const ALL_SEARCH_PROVIDERS: SearchProvider[] = [
  tavilyProvider,
  braveProvider,
  exaProvider,
  serperProvider,
  searxngProvider,
  duckDuckGoHtmlProvider,
  wikipediaProvider,
  googleNewsRssProvider,
  youtubeSearchProvider,
  hackerNewsProvider,
  redditProvider,
  githubProvider,
  stackExchangeProvider,
  arxivProvider,
];
