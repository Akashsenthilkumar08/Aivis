import { SEARCH_LIMITS } from './config';
import type { ExtractedPage } from './types';

const pageCache = new Map<string, { expiresAt: number; page: ExtractedPage }>();
const robotsCache = new Map<string, { expiresAt: number; disallowed: string[] }>();

async function isAllowedByRobots(rawUrl: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const u = new URL(rawUrl);
    const origin = u.origin;
    const now = Date.now();
    let entry = robotsCache.get(origin);
    if (!entry || entry.expiresAt < now) {
      try {
        const res = await fetch(`${origin}/robots.txt`, {
          headers: { 'User-Agent': SEARCH_LIMITS.USER_AGENT },
          signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(2000)]) : AbortSignal.timeout(2000),
        });
        const disallowed: string[] = [];
        if (res.ok) {
          const txt = await res.text();
          let inStar = false;
          for (const line of txt.split(/\r?\n/)) {
            const clean = line.split('#')[0].trim();
            if (/^user-agent:\s*\*/i.test(clean)) inStar = true;
            else if (/^user-agent:/i.test(clean)) inStar = false;
            else if (inStar && /^disallow:\s*(.+)/i.test(clean)) {
              const p = clean.replace(/^disallow:\s*/i, '').trim();
              if (p) disallowed.push(p);
            }
          }
        }
        entry = { expiresAt: now + 30 * 60 * 1000, disallowed };
      } catch {
        entry = { expiresAt: now + 10 * 60 * 1000, disallowed: [] };
      }
      robotsCache.set(origin, entry);
    }

    return !entry.disallowed.some((rule) => rule === '/' || (rule.length > 1 && u.pathname.startsWith(rule)));
  } catch {
    return true;
  }
}

function stripHtmlToText(html: string): { title: string; text: string } {
  const title =
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() || '';

  // Remove script, style, nav, header, footer, aside, noscript
  const cleaned = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|aside|form)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|article|section)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title, text: cleaned };
}

export async function extractPageContent(url: string, signal?: AbortSignal): Promise<ExtractedPage> {
  const now = Date.now();
  const cached = pageCache.get(url);
  if (cached && cached.expiresAt > now) {
    return cached.page;
  }

  const allowed = await isAllowedByRobots(url, signal);
  if (!allowed) {
    return { url, title: url, passages: [], text: '', skippedReason: 'Disallowed by robots.txt' };
  }

  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': SEARCH_LIMITS.USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
      },
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(SEARCH_LIMITS.PAGE_FETCH_TIMEOUT_MS)])
        : AbortSignal.timeout(SEARCH_LIMITS.PAGE_FETCH_TIMEOUT_MS),
    });

    if (res.status === 401 || res.status === 402 || res.status === 403) {
      return { url, title: url, passages: [], text: '', skippedReason: `Access restricted (HTTP ${res.status})` };
    }
    if (!res.ok) {
      return { url, title: url, passages: [], text: '', skippedReason: `HTTP ${res.status}` };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('text/plain')) {
      return { url, title: url, passages: [], text: '', skippedReason: `Unsupported content type` };
    }

    const raw = (await res.text()).slice(0, SEARCH_LIMITS.MAX_PAGE_BYTES);
    if (/captcha|verify you are human|cf-turnstile|subscribe to continue reading|sign in to continue/i.test(raw)) {
      return { url, title: url, passages: [], text: '', skippedReason: 'Paywall, login, or CAPTCHA detected' };
    }

    const { title, text } = stripHtmlToText(raw);
    const passages = text
      .split(/\n+/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 45)
      .slice(0, 8);

    const page: ExtractedPage = {
      url,
      title: title || url,
      passages,
      text: passages.join('\n\n').slice(0, 4000),
    };
    pageCache.set(url, { expiresAt: now + SEARCH_LIMITS.PAGE_CACHE_TTL_MS, page });
    return page;
  } catch (err: any) {
    return {
      url,
      title: url,
      passages: [],
      text: '',
      skippedReason: err?.name === 'TimeoutError' ? 'Page fetch timed out' : String(err?.message || 'Fetch error'),
    };
  }
}
