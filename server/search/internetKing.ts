import { SEARCH_ENGINE_NAME, SEARCH_LIMITS } from './config';
import { extractPageContent } from './extractor';
import { ALL_SEARCH_PROVIDERS } from './providers';
import { buildQueryPlan } from './queryPlanner';
import { mergeDedupeAndRank } from './ranker';
import { synthesizeAnswer } from './synthesizer';
import type {
  ExtractedPage,
  InternetKingProgressEvent,
  ProviderTelemetry,
  SearchProvider,
  SearchResult,
} from './types';

export interface InternetKingRunResult {
  ok: boolean;
  engineName: string;
  searchId: string;
  query: string;
  queries: string[];
  intent: string;
  language: string;
  results: SearchResult[];
  pagesRead: ExtractedPage[];
  providers: ProviderTelemetry[];
  answer: string;
  durationMs: number;
  cached?: boolean;
  error?: string;
}

const queryCache = new Map<string, { expiresAt: number; data: InternetKingRunResult }>();

export interface RunInternetKingOptions {
  query: string;
  maxResults?: number;
  mode?: 'fast' | 'deep';
  providers?: SearchProvider[];
  onEvent?: (evt: InternetKingProgressEvent) => void;
  signal?: AbortSignal;
}

export async function runInternetKingSearch(opts: RunInternetKingOptions): Promise<InternetKingRunResult> {
  const startedAt = Date.now();
  const searchId = `ik_${startedAt}_${Math.random().toString(36).slice(2, 6)}`;
  const maxResults = Math.min(15, Math.max(3, opts.maxResults ?? SEARCH_LIMITS.DEFAULT_TOP_RESULTS));
  const mode = opts.mode || 'deep';

  const plan = buildQueryPlan(opts.query);
  const cacheKey = `${mode}:${maxResults}:${plan.normalizedQuery.toLowerCase()}`;
  const cached = queryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    opts.onEvent?.({
      type: 'internet_king_event',
      searchId,
      phase: 'done',
      query: plan.normalizedQuery,
      queries: plan.queries,
      answer: cached.data.answer,
      sources: cached.data.results,
    });
    return { ...cached.data, searchId, cached: true };
  }

  const totalController = new AbortController();
  const totalTimer = setTimeout(() => {
    totalController.abort(new Error('Search time limit reached'));
  }, SEARCH_LIMITS.TOTAL_SEARCH_TIMEOUT_MS);

  const combinedSignal = opts.signal
    ? AbortSignal.any([opts.signal, totalController.signal])
    : totalController.signal;

  try {
    const providerPool = opts.providers || ALL_SEARCH_PROVIDERS;
    const selectedProviders = providerPool.filter(
      (p) => p.config.enabled && plan.providerIds.includes(p.config.id)
    );

    const telemetry: ProviderTelemetry[] = [];
    const rawLists: Array<{ providerId: string; results: SearchResult[] }> = [];

    await Promise.all(
      selectedProviders.map(async (provider) => {
        if (!provider.isConfigured()) {
          telemetry.push({
            id: provider.config.id,
            label: provider.config.label,
            sourceType: provider.config.sourceType,
            status: 'skipped',
            count: 0,
            latencyMs: 0,
          });
          return;
        }

        const pStart = Date.now();
        opts.onEvent?.({
          type: 'internet_king_event',
          searchId,
          phase: 'provider_started',
          query: plan.normalizedQuery,
          queries: plan.queries,
          providerId: provider.config.id,
          providerLabel: provider.config.label,
          sourceType: provider.config.sourceType,
        });

        try {
          const primaryQuery = plan.queries[0] || plan.normalizedQuery;
          const res = await provider.search(primaryQuery, {
            maxResults: provider.config.maxResults,
            intent: plan.intent,
            language: plan.language,
            signal: combinedSignal,
          });
          const latencyMs = Date.now() - pStart;
          rawLists.push({ providerId: provider.config.id, results: res });
          telemetry.push({
            id: provider.config.id,
            label: provider.config.label,
            sourceType: provider.config.sourceType,
            status: 'ok',
            count: res.length,
            latencyMs,
          });
          opts.onEvent?.({
            type: 'internet_king_event',
            searchId,
            phase: 'provider_result',
            providerId: provider.config.id,
            providerLabel: provider.config.label,
            sourceType: provider.config.sourceType,
            status: 'ok',
            count: res.length,
            latencyMs,
            results: res.slice(0, 4),
          });
        } catch (err: any) {
          const latencyMs = Date.now() - pStart;
          const errMsg = String(err?.message || 'Provider failed');
          telemetry.push({
            id: provider.config.id,
            label: provider.config.label,
            sourceType: provider.config.sourceType,
            status: 'failed',
            count: 0,
            latencyMs,
            error: errMsg,
          });
          opts.onEvent?.({
            type: 'internet_king_event',
            searchId,
            phase: 'provider_result',
            providerId: provider.config.id,
            providerLabel: provider.config.label,
            sourceType: provider.config.sourceType,
            status: 'failed',
            count: 0,
            latencyMs,
            error: errMsg,
          });
        }
      })
    );

    const ranked = mergeDedupeAndRank(rawLists, plan.normalizedQuery, plan.intent, maxResults);

    let pagesRead: ExtractedPage[] = [];
    if (mode === 'deep' && ranked.length > 0 && !combinedSignal.aborted) {
      const toRead = ranked.slice(0, SEARCH_LIMITS.MAX_PAGES_TO_READ);
      pagesRead = await Promise.all(
        toRead.map(async (item) => {
          opts.onEvent?.({
            type: 'internet_king_event',
            searchId,
            phase: 'page_reading',
            url: item.url,
            title: item.title,
          });
          const page = await extractPageContent(item.url, combinedSignal);
          opts.onEvent?.({
            type: 'internet_king_event',
            searchId,
            phase: 'page_done',
            url: item.url,
            title: page.title || item.title,
            status: page.skippedReason ? 'failed' : 'ok',
          });
          return page;
        })
      );
    }

    const answer = await synthesizeAnswer({
      query: plan.normalizedQuery,
      language: plan.language,
      results: ranked,
      pages: pagesRead,
      signal: combinedSignal,
      onDelta: (delta) => {
        opts.onEvent?.({
          type: 'internet_king_event',
          searchId,
          phase: 'answer_streaming',
          delta,
        });
      },
    });

    const result: InternetKingRunResult = {
      ok: ranked.length > 0 && Boolean(answer.trim()),
      engineName: SEARCH_ENGINE_NAME,
      searchId,
      query: plan.normalizedQuery,
      queries: plan.queries,
      intent: plan.intent,
      language: plan.language,
      results: ranked,
      pagesRead,
      providers: telemetry,
      answer,
      durationMs: Date.now() - startedAt,
    };

    if (result.ok) {
      queryCache.set(cacheKey, { expiresAt: Date.now() + SEARCH_LIMITS.QUERY_CACHE_TTL_MS, data: result });
    }

    opts.onEvent?.({
      type: 'internet_king_event',
      searchId,
      phase: 'done',
      query: plan.normalizedQuery,
      queries: plan.queries,
      answer,
      sources: ranked,
    });

    return result;
  } catch (err: any) {
    const errMsg = String(err?.message || 'Internet King search failed');
    opts.onEvent?.({
      type: 'internet_king_event',
      searchId,
      phase: 'error',
      error: errMsg,
    });
    return {
      ok: false,
      engineName: SEARCH_ENGINE_NAME,
      searchId,
      query: plan.normalizedQuery,
      queries: plan.queries,
      intent: plan.intent,
      language: plan.language,
      results: [],
      pagesRead: [],
      providers: [],
      answer: 'Search could not be completed. Please try again.',
      durationMs: Date.now() - startedAt,
      error: errMsg,
    };
  } finally {
    clearTimeout(totalTimer);
  }
}
