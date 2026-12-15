export type SearchIntent =
  | 'general'
  | 'news'
  | 'video'
  | 'code'
  | 'academic'
  | 'shopping'
  | 'local'
  | 'definition';

export type SearchLanguage = 'en' | 'ta' | 'mixed';

export interface SearchResult {
  title: string;
  url: string;
  canonicalUrl?: string;
  snippet: string;
  source: string;
  sourceType: 'web' | 'news' | 'video' | 'code' | 'academic' | 'encyclopedia' | 'community';
  publishedAt?: string;
  score?: number;
  providers?: string[];
  domain?: string;
  favicon?: string;
}

export interface SearchOptions {
  maxResults?: number;
  intent?: SearchIntent;
  language?: SearchLanguage;
  signal?: AbortSignal;
}

export interface ProviderConfig {
  id: string;
  label: string;
  sourceType: SearchResult['sourceType'];
  enabled: boolean;
  timeoutMs: number;
  maxResults: number;
  rateLimitPerMin: number;
  requiresKey?: string;
}

export interface SearchProvider {
  config: ProviderConfig;
  isConfigured: () => boolean;
  search: (query: string, opts: SearchOptions) => Promise<SearchResult[]>;
}

export interface ProviderTelemetry {
  id: string;
  label: string;
  sourceType: SearchResult['sourceType'];
  status: 'ok' | 'failed' | 'skipped';
  count: number;
  latencyMs: number;
  error?: string;
}

export interface ExtractedPage {
  url: string;
  title: string;
  author?: string;
  publishedAt?: string;
  passages: string[];
  text: string;
  skippedReason?: string;
}

export interface InternetKingProgressEvent {
  type: 'internet_king_event';
  searchId: string;
  phase:
    | 'provider_started'
    | 'provider_result'
    | 'page_reading'
    | 'page_done'
    | 'answer_streaming'
    | 'done'
    | 'error';
  query?: string;
  queries?: string[];
  providerId?: string;
  providerLabel?: string;
  sourceType?: SearchResult['sourceType'];
  status?: 'ok' | 'failed' | 'skipped';
  count?: number;
  latencyMs?: number;
  results?: SearchResult[];
  url?: string;
  title?: string;
  delta?: string;
  answer?: string;
  sources?: SearchResult[];
  error?: string;
}
