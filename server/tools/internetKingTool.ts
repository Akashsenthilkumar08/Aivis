import { SEARCH_ENGINE_NAME } from '../search/config';
import { runInternetKingSearch } from '../search/internetKing';
import type { LiveToolDefinition, ToolContext } from './registry';
import { executeWithFallback } from './fallbackChain';

export const internetKingSearchTool: LiveToolDefinition = {
  name: 'internet_king_search',
  description:
    `${SEARCH_ENGINE_NAME} multi-source deep web search engine. ` +
    'Use this for current events, facts, prices, people, products, news, Tamil/English queries, ' +
    'or whenever the user asks to "search", "find", "look up", or asks for "latest". ' +
    'Searches web, news, Wikipedia, YouTube, Reddit, Hacker News, GitHub, Stack Overflow, and arXiv in parallel, reads top pages, and returns cited answers.',
  riskLevel: 'safe',
  parameters: {
    query: {
      type: 'string',
      description: 'The user search query (supports English, Tamil, and mixed languages).',
      required: true,
      maxLength: 400,
    },
    mode: {
      type: 'string',
      description: 'Search depth: "deep" (reads top pages + cited synthesis) or "fast" (snippets only).',
      required: false,
      enum: ['deep', 'fast'],
    },
    max_results: {
      type: 'number',
      description: 'Maximum number of ranked sources to return (default 10).',
      required: false,
    },
  },
  timeoutMs: 28_000,
  async handler(args, ctx: ToolContext) {
    const query = String(args.query || '').trim();
    const mode = args.mode === 'fast' ? 'fast' : 'deep';
    const maxResults = typeof args.max_results === 'number' ? args.max_results : 10;

    if (!query) {
      return { ok: false, error: 'Please provide a search query.' };
    }

    return executeWithFallback(
      'internet_king_search',
      async () => {
        const res = await runInternetKingSearch({
          query,
          mode,
          maxResults,
          signal: ctx.signal,
          onEvent: (evt) => ctx.clientEmit(evt as unknown as Record<string, unknown>),
        });

        if (!res.ok) {
          return {
            ok: false,
            error: res.error || `${SEARCH_ENGINE_NAME} found no reliable results.`,
            engineName: res.engineName,
            providers: res.providers,
          };
        }

        return {
          ok: true,
          engineName: res.engineName,
          query: res.query,
          queries: res.queries,
          intent: res.intent,
          language: res.language,
          answer: res.answer,
          results: res.results,
          providers: res.providers,
          pagesReadCount: res.pagesRead.filter((p) => !p.skippedReason).length,
          durationMs: res.durationMs,
        };
      },
      { query, mode, max_results: maxResults },
      ctx.clientEmit
    );
  },
};
