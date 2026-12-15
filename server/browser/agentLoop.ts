/**
 * agentLoop — drives a Playwright BrowserSession toward a goal using an LLM
 * to pick the next action after each page-state snapshot.
 *
 * Security model:
 * - ALL page content (body text, element labels) is UNTRUSTED DATA.
 * - Prompt-injection defence: the LLM is instructed to output ONLY structured JSON.
 * - Safety guards: password typing blocked, payment-form submission blocked,
 *   CAPTCHA detection → stop with explanation.
 * 
 * Phase 3 improvements:
 * - Sensible limits (max steps, per-step timeout, retries with backoff)
 * - JSON repair and validation
 * - Goal rewriting for non-English terms
 * 
 * Phase 6-7 improvements (MASTER IMPLEMENTATION):
 * - Validated action schema with Zod
 * - Smart Playwright locators (getByRole, getByLabel, etc.)
 * - Pre-action element verification
 * - Enhanced action executor with better error handling
 */

import type { BrowserSession, PageSnapshot } from './browserSession';
import type { ValidatedBrowseAction } from './actionSchema';
import { executeValidatedAction, actionToEnglish as actionToEnglishNew } from './actionExecutor';
import { detectAndAutoFillLogin } from './credentialManager';

// ═══════════════════════════════════════════════════════════════════════════
// BROWSER AGENT LIMITS (Phase 3)
// ═══════════════════════════════════════════════════════════════════════════

const BROWSER_LIMITS = {
  MAX_STEPS: 25,                    // Maximum actions per browsing session
  PER_STEP_TIMEOUT_MS: 15_000,     // 15s timeout for each action
  TOTAL_TIMEOUT_MS: 120_000,       // 2 min total timeout
  MAX_RETRIES: 3,                   // Max retries for failed actions
  RETRY_BACKOFF_MS: 1000,          // Backoff between retries (1s, 2s, 3s)
  MAX_LOOP_REPEATS: 3,             // Detect infinite loops
};

// LLM client type — flexible to support multiple providers
// Phase 6: Now returns ValidatedBrowseAction for type safety
export interface LLMClient {
  generateAction(snapshot: PageSnapshot, goal: string, history: string[], screenshot?: Buffer): Promise<ValidatedBrowseAction | null>;
  extractResults(snapshot: PageSnapshot, goal: string): Promise<{ items: BrowseResultItem[]; summary: string }>;
}

// Legacy type alias for backward compatibility
export type BrowseAction = ValidatedBrowseAction;

export interface BrowseProgressEvent {
  step: number;
  maxSteps: number;
  status: string; // plain English
  url: string;
  action?: ValidatedBrowseAction;
}

export interface BrowseResult {
  success: boolean;
  url: string;
  stepCount: number;
  items: BrowseResultItem[];
  summary: string;
  error?: string;
}

export interface BrowseResultItem {
  title: string;
  url?: string;
  description?: string;
  [key: string]: unknown;
}

// Use actionToEnglish from actionExecutor
const actionToEnglish = actionToEnglishNew;

function loopKey(action: ValidatedBrowseAction): string {
  if (action.type === 'click' || action.type === 'type') return `${action.type}:${action.target}`;
  if (action.type === 'goto') return `goto:${action.url}`;
  if (action.type === 'youtube_control') return `youtube:${action.control}`;
  if (action.type === 'search_web') return `search:${action.query}`;
  return action.type;
}

/** Infer starting URL from goal description - INTERNET KING MODE */
function inferUrlFromGoal(goal: string): string | undefined {
  const lower = goal.toLowerCase();

  // ════════════════════════════════════════════════════════════════════════════
  // DIRECT DOMAIN MATCHES
  // ════════════════════════════════════════════════════════════════════════════
  
  if (lower.includes('devpost')) return 'https://devpost.com/hackathons';
  if (lower.includes('linkedin')) return 'https://www.linkedin.com/jobs';
  if (lower.includes('amazon')) return 'https://www.amazon.com';
  if (lower.includes('github') || lower.includes('git hub')) return 'https://github.com';
  if (lower.includes('google')) return 'https://www.google.com';
  if (lower.includes('wikipedia')) return 'https://www.wikipedia.org';
  
  // YouTube: ALWAYS go to search results, never to homepage (homepage doesn't have accessible search)
  if (lower.includes('youtube')) {
    const searchQuery = goal.replace(/youtube|on\s+youtube|in\s+youtube/gi, '').trim();
    if (searchQuery.length > 0) {
      return `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
    }
    // Fallback to homepage if no query extracted, but this is rare
    return 'https://www.youtube.com';
  }
  
  if (lower.includes('twitter') || lower.includes('x.com')) return 'https://x.com';
  if (lower.includes('reddit')) return 'https://www.reddit.com';
  if (lower.includes('stackoverflow') || lower.includes('stack overflow')) return 'https://stackoverflow.com';
  if (lower.includes('medium')) return 'https://medium.com';
  if (lower.includes('quora')) return 'https://www.quora.com';

  // ════════════════════════════════════════════════════════════════════════════
  // CATEGORY-BASED INFERENCE - INTERNET KING ENHANCED
  // ════════════════════════════════════════════════════════════════════════════
  
  const domainPatterns: Record<string, { url: string; query?: boolean }> = {
    // Job & Career Search
    hackathon: { url: 'https://devpost.com/hackathons' },
    internship: { url: 'https://www.linkedin.com/jobs', query: true },
    job: { url: 'https://www.linkedin.com/jobs', query: true },
    'job search': { url: 'https://www.linkedin.com/jobs', query: true },
    
    // Learning & Reference
    tutorial: { url: 'https://www.google.com', query: true },
    course: { url: 'https://www.google.com', query: true },
    learn: { url: 'https://www.google.com', query: true },
    education: { url: 'https://www.google.com', query: true },
    
    // Product & Shopping
    book: { url: 'https://www.amazon.com', query: true },
    product: { url: 'https://www.amazon.com', query: true },
    buy: { url: 'https://www.amazon.com', query: true },
    shop: { url: 'https://www.amazon.com', query: true },
    
    // Code & Development
    code: { url: 'https://github.com', query: true },
    'open source': { url: 'https://github.com', query: true },
    'coding problem': { url: 'https://stackoverflow.com', query: true },
    'programming question': { url: 'https://stackoverflow.com', query: true },
    
    // News & Information
    news: { url: 'https://www.google.com', query: true },
    article: { url: 'https://medium.com', query: true },
    research: { url: 'https://www.google.com', query: true },
    'question': { url: 'https://www.quora.com', query: true },
    
    // Entertainment & Video
    video: { url: 'https://www.youtube.com', query: true },
    music: { url: 'https://www.youtube.com', query: true },
    
    // Social & Discussion
    discussion: { url: 'https://www.reddit.com', query: true },
    community: { url: 'https://www.reddit.com', query: true },
  };

  // Try exact matches first
  for (const [keyword, { url, query }] of Object.entries(domainPatterns)) {
    if (lower.includes(keyword)) {
      console.log('[BrowseAgent] 🌐 INTERNET KING: Inferred domain from keyword:', keyword, '→', url);
      
      // If domain supports query params, construct search URL
      if (query) {
        const searchQuery = goal.replace(new RegExp(keyword, 'i'), '').trim();
        if (searchQuery.length > 0) {
          if (url.includes('linkedin.com')) {
            return `${url}?keywords=${encodeURIComponent(searchQuery)}`;
          } else if (url.includes('amazon.com')) {
            return `${url}/s?k=${encodeURIComponent(searchQuery)}`;
          } else if (url.includes('github.com')) {
            return `${url}/search?q=${encodeURIComponent(searchQuery)}`;
          } else if (url.includes('stackoverflow.com')) {
            return `${url}/search?q=${encodeURIComponent(searchQuery)}`;
          } else if (url.includes('medium.com')) {
            return `${url}/search?q=${encodeURIComponent(searchQuery)}`;
          } else if (url.includes('quora.com')) {
            return `${url}/search?q=${encodeURIComponent(searchQuery)}`;
          } else if (url.includes('reddit.com')) {
            return `${url}/search?q=${encodeURIComponent(searchQuery)}`;
          } else if (url.includes('youtube.com')) {
            return `${url}/results?search_query=${encodeURIComponent(searchQuery)}`;
          }
        }
      }
      
      return url;
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // FALLBACK: UNIVERSAL GOOGLE SEARCH (INTERNET KING MODE)
  // ════════════════════════════════════════════════════════════════════════════
  
  // Extract meaningful query from goal
  const cleanGoal = goal
    .replace(/^(open|search|find|look\s+up|browse|research|search\s+for)\s+/i, '')
    .replace(/\s+(on|in|at|via|using)\s+/i, ' ')
    .trim();
  
  const searchQuery = cleanGoal || goal;
  const googleUrl = `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`;
  
  console.log('[BrowseAgent] 🌐 INTERNET KING: Universal Google search -', searchQuery);
  return googleUrl;
}

/** Convert a numbered element string "[3]" to selector format */
function elementIndexToSelector(snapshot: PageSnapshot, target: string): string | null {
  const match = target.match(/^\[(\d+)\]$/);
  if (!match) return null;
  const idx = parseInt(match[1], 10) - 1;
  const entry = snapshot.interactiveElements[idx];
  if (!entry) return null;
  return `__ELEMENT_INDEX__:${idx}`;
}

/** Detect if page is a search engine/portal and extract search query from goal - INTERNET KING MODE */
function detectSearchContext(snapshot: PageSnapshot, goal: string): { isSearchPage: boolean; query?: string; engine?: string } {
  const url = snapshot.url.toLowerCase();
  const bodyLower = snapshot.bodyText.toLowerCase();
  const titleLower = snapshot.title.toLowerCase();

  // ════════════════════════════════════════════════════════════════════════════
  // DETECT KNOWN SEARCH PAGES - INTERNET KING COVERAGE
  // ════════════════════════════════════════════════════════════════════════════
  
  let engine: string | undefined;
  
  if (url.includes('wikipedia.org')) engine = 'Wikipedia';
  else if (url.includes('google.com')) engine = 'Google';
  else if (url.includes('bing.com')) engine = 'Bing';
  else if (url.includes('duckduckgo.com')) engine = 'DuckDuckGo';
  else if (url.includes('yahoo.com')) engine = 'Yahoo';
  else if (url.includes('linkedin.com')) engine = 'LinkedIn';
  else if (url.includes('amazon.com')) engine = 'Amazon';
  else if (url.includes('ebay.com')) engine = 'eBay';
  else if (url.includes('youtube.com')) engine = 'YouTube';
  else if (url.includes('reddit.com')) engine = 'Reddit';
  else if (url.includes('stackoverflow.com')) engine = 'Stack Overflow';
  else if (url.includes('medium.com')) engine = 'Medium';
  else if (url.includes('quora.com')) engine = 'Quora';
  else if (url.includes('github.com')) engine = 'GitHub';
  else if (titleLower.includes('search') || bodyLower.includes('search result')) engine = 'Generic';

  const isSearchPage = !!engine;

  if (!isSearchPage) return { isSearchPage: false };

  // ════════════════════════════════════════════════════════════════════════════
  // EXTRACT QUERY FROM GOAL - INTERNET KING PARSER
  // ════════════════════════════════════════════════════════════════════════════
  
  let query = goal;
  const patterns = [
    /search\s+(?:for\s+)?(.+?)(?:\s+on\s+|$)/i,
    /find\s+(?:about\s+)?(.+?)(?:\s+on\s+|$)/i,
    /look\s+up\s+(.+?)(?:\s+on\s+|$)/i,
    /about\s+(.+?)(?:\s+on\s+|$)/i,
    /^\s*(.+?)\s+(?:on\s+wikipedia|in\s+wikipedia|on\s+google|on\s+amazon|on\s+linkedin|on\s+github)/i,
    /open\s+.+?\s+and\s+(?:search\s+for\s+)?(.+?)$/i,
  ];

  for (const pattern of patterns) {
    const match = goal.match(pattern);
    if (match) {
      query = match[1].trim();
      break;
    }
  }

  console.log(`[BrowseAgent] 🌐 INTERNET KING: Search page detected (${engine}). Query: "${query}"`);
  return { isSearchPage: true, query, engine };
}

/** Multi-engine search fallback - INTERNET KING SUPER POWER */
function getSearchFallbackUrls(goal: string, primaryEngine: string): string[] {
  const cleanQuery = goal
    .replace(/^(search|find|look\s+up|browse|research|search\s+for)\s+/i, '')
    .replace(/\s+(?:on|in|at|via|using).+$/i, '')
    .trim();

  const encoded = encodeURIComponent(cleanQuery);
  
  // Build fallback chain based on query type
  const fallbacks: string[] = [];

  // For YouTube: Always use direct search results URL, never try homepage
  if (primaryEngine === 'YouTube') {
    fallbacks.push(`https://www.youtube.com/results?search_query=${encoded}`);
  }

  // Always include Google as universal fallback
  if (primaryEngine !== 'Google') {
    fallbacks.push(`https://www.google.com/search?q=${encoded}`);
  }

  // Add specialized search engines based on query keywords
  if (cleanQuery.match(/\b(how|why|what|question)\b/i)) {
    fallbacks.push(`https://www.quora.com/search?q=${encoded}`);
  }
  
  if (cleanQuery.match(/\b(code|programming|software|debug|javascript|python)\b/i)) {
    fallbacks.push(`https://stackoverflow.com/search?q=${encoded}`);
  }
  
  if (cleanQuery.match(/\b(article|blog|story|read)\b/i)) {
    fallbacks.push(`https://medium.com/search?q=${encoded}`);
  }
  
  if (cleanQuery.match(/\b(video|music|film|movie|watch)\b/i)) {
    fallbacks.push(`https://www.youtube.com/results?search_query=${encoded}`);
  }
  
  if (cleanQuery.match(/\b(discussion|community|forum|talk)\b/i)) {
    fallbacks.push(`https://www.reddit.com/search?q=${encoded}`);
  }
  
  if (cleanQuery.match(/\b(product|book|buy|price)\b/i)) {
    fallbacks.push(`https://www.amazon.com/s?k=${encoded}`);
  }

  // Add Bing as general fallback
  if (primaryEngine !== 'Bing' && !fallbacks.some(url => url.includes('bing'))) {
    fallbacks.push(`https://www.bing.com/search?q=${encoded}`);
  }

  console.log(`[BrowseAgent] 🌐 INTERNET KING: Generated ${fallbacks.length} fallback search engines`);
  return fallbacks;
}

/** Find search input element in interactive elements - INTERNET KING UNIVERSAL SEARCH */
function findSearchInput(snapshot: PageSnapshot): number | null {
  const url = snapshot.url.toLowerCase();
  
  // ════════════════════════════════════════════════════════════════════════════
  // SITE-SPECIFIC SEARCH BOX DETECTION
  // ════════════════════════════════════════════════════════════════════════════
  
  // Priority patterns for different search engines
  const searchPatterns = [
    // Generic search box indicators (highest priority)
    /\[input\].*search/i,
    /\[input\].*query/i,
    /search\s+box/i,
    /search\s+input/i,
    
    // YouTube specific - search input has specific attributes
    /youtube.*search/i,
    /\[input\].*youtube/i,
    /search.*youtube/i,
    
    // Wikipedia specific
    /wikipedia.*search/i,
    /search\s+wikipedia/i,
    
    // Google specific
    /google.*search/i,
    /\[input\].*google/i,
    
    // Amazon specific
    /amazon.*search/i,
    /\[input\].*amazon/i,
    
    // LinkedIn specific
    /linkedin.*search/i,
    /\[input\].*linkedin/i,
    
    // General fallbacks
    /search/i,
    /query/i,
    /find/i,
  ];

  // First pass: exact pattern matching
  for (let i = 0; i < snapshot.interactiveElements.length; i++) {
    const el = snapshot.interactiveElements[i];
    for (const pattern of searchPatterns) {
      if (pattern.test(el)) {
        console.log(`[BrowseAgent] 🔍 INTERNET KING: Found search input at index ${i + 1} -`, el);
        return i + 1; // Convert to 1-indexed
      }
    }
  }

  // Second pass: look for input elements with placeholder or aria-label
  for (let i = 0; i < snapshot.interactiveElements.length; i++) {
    const el = snapshot.interactiveElements[i].toLowerCase();
    if (
      el.includes('placeholder=') ||
      el.includes('aria-label=') ||
      el.includes('[input]') ||
      el.includes('type="text"')
    ) {
      console.log(`[BrowseAgent] 🔍 INTERNET KING: Using input element at index ${i + 1} as search box`);
      return i + 1;
    }
  }

  // Third pass: usually first interactive element is search on major sites
  if (snapshot.interactiveElements.length > 0) {
    console.log(`[BrowseAgent] 🔍 INTERNET KING: Fallback to first element (index 1) as search box`);
    return 1;
  }

  return null;
}

/** YouTube-specific: Find video result element */
function findYouTubeVideo(snapshot: PageSnapshot, videoTitle?: string): number | null {
  if (!snapshot.url.includes('youtube.com')) return null;
  
  // YouTube video results typically have [role="link"] with video title
  for (let i = 0; i < snapshot.interactiveElements.length; i++) {
    const el = snapshot.interactiveElements[i].toLowerCase();
    
    // Check if it's a video link (contains video or video title)
    if (
      el.includes('[role="link"]') &&
      (el.includes('video') || el.includes('v=') || el.includes('shorts'))
    ) {
      // Optional: match specific title if provided
      if (!videoTitle || el.includes(videoTitle.toLowerCase())) {
        console.log(`[BrowseAgent] 🎬 YouTube: Found video result at index ${i + 1} -`, el);
        return i + 1;
      }
    }
  }
  
  // Fallback: return first video-like link
  for (let i = 0; i < snapshot.interactiveElements.length; i++) {
    const el = snapshot.interactiveElements[i].toLowerCase();
    if (el.includes('[role="link"]') && (el.includes('video') || el.includes('v=') || el.includes('shorts'))) {
      console.log(`[BrowseAgent] 🎬 YouTube: Found first video link at index ${i + 1}`);
      return i + 1;
    }
  }
  
  return null;
}

/** YouTube-specific: Check if video is already playing */
function isYouTubeVideoPlaying(snapshot: PageSnapshot): boolean {
  if (!snapshot.url.includes('youtube.com')) return false;
  
  // YouTube has specific elements when video is playing
  const body = snapshot.bodyText.toLowerCase();
  
  // Check for video player indicators
  if (body.includes('watch') || body.includes('youtube player') || body.includes('video player')) {
    return true;
  }
  
  // Check URL for watch pattern
  if (snapshot.url.includes('/watch') || snapshot.url.includes('/shorts')) {
    return true;
  }
  
  return false;
}

/** YouTube-specific: Extract video ID from URL */
function extractYouTubeVideoId(url: string): string | null {
  const patterns = [
    /youtube\.com\/watch\?v=([a-zA-Z0-9_-]+)/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]+)/,
    /youtu\.be\/([a-zA-Z0-9_-]+)/,
  ];
  
  for (const pattern of patterns) {
    const match = url.match(pattern);
    if (match) return match[1];
  }
  
  return null;
}

/** YouTube-specific: Generate play actions after search results */
function generateYouTubePlayActions(videoTitle?: string): BrowseAction[] | null {
  // If URL already shows video playing, we're done
  if (videoTitle && videoTitle.includes('/watch')) {
    console.log('[BrowseAgent] 🎬 YouTube video already playing');
    return null;
  }
  
  // Return click action to first video result
  return [
    { type: 'click', target: '[1]', label: 'First video result' },
    { type: 'wait', ms: 2000 }, // Wait for player to load
    { type: 'press', key: 'K' }, // Press 'K' to toggle play/pause (YouTube keyboard shortcut)
  ];
}

/** Generate multi-step search sequence */
function generateSearchActions(query: string, searchInputIndex: number): ValidatedBrowseAction[] {
  return [
    { type: 'click', target: `[${searchInputIndex}]`, label: 'Search input' },
    { type: 'type', target: `[${searchInputIndex}]`, text: query },
    { type: 'press', key: 'Enter' },
    { type: 'wait', ms: 1500 }, // Wait for results to load
  ];
}

// Phase 6-7: executeAction removed - now using executeValidatedAction from actionExecutor.ts

export async function runBrowseGoal(
  goal: string,
  startUrl: string | undefined,
  maxSteps: number,
  timeoutMs: number,
  onProgress: (evt: BrowseProgressEvent) => void,
  session: BrowserSession,
  llmClient: LLMClient,
  signal: AbortSignal
): Promise<BrowseResult> {
  // Check for cancellation before starting
  if (signal.aborted) {
    return {
      success: false,
      url: session.currentUrl(),
      stepCount: 0,
      items: [],
      summary: 'Browsing was cancelled by user.',
      error: 'Cancelled by user.',
    };
  }
  const deadline = Date.now() + timeoutMs;
  let step = 0;
  const actionHistory: string[] = [];
  const loopCounters: Record<string, number> = {};
  let pendingSearchActions: ValidatedBrowseAction[] = [];

  console.log('[BrowseAgent] Starting goal:', goal);
  console.log('[BrowseAgent] StartUrl:', startUrl || 'none provided');

  // FIX: If startUrl is YouTube homepage, convert to search results URL
  let actualStartUrl = startUrl;
  if (actualStartUrl && actualStartUrl.includes('youtube.com') && !actualStartUrl.includes('/results') && !actualStartUrl.includes('/watch')) {
    // Extract query from goal to construct search URL
    const cleanGoal = goal
      .replace(/^(search|find|look\s+up|browse|research|search\s+for)\s+(?:for\s+)?/i, '')
      .replace(/\s+(?:on|in|youtube)/i, '')
      .trim();
    
    if (cleanGoal.length > 0) {
      actualStartUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanGoal)}`;
      console.log('[BrowseAgent] 🎬 YouTube homepage detected, converted to search results URL:', actualStartUrl);
    }
  }
  
  // FIX: If no startUrl provided, try to infer from goal
  if (!actualStartUrl) {
    console.log('[BrowseAgent] No startUrl provided, inferring from goal...');
    actualStartUrl = inferUrlFromGoal(goal);
  }

  if (actualStartUrl) {
    step++;
    onProgress({
      step,
      maxSteps,
      status: `Opening ${actualStartUrl}`,
      url: actualStartUrl,
      action: { type: 'goto', url: actualStartUrl },
    });
    console.log('[BrowseAgent] Navigating to:', actualStartUrl);
    await session.goto(actualStartUrl);
  }

  while (step < maxSteps) {
    // Check for user cancellation FIRST
    if (signal.aborted) {
      console.log('[BrowseAgent] ⏹️ Task cancelled by user');
      return {
        success: false,
        url: session.currentUrl(),
        stepCount: step,
        items: [],
        summary: 'Task stopped by user.',
        error: 'Cancelled by user.',
      };
    }

    if (Date.now() > deadline) {
      return {
        success: false,
        url: session.currentUrl(),
        stepCount: step,
        items: [],
        summary: 'Reached time limit before completing the goal.',
        error: `Time limit of ${Math.round(timeoutMs / 1000)}s exceeded.`,
      };
    }

    const snapshot = await session.getPageSnapshot();

    // Auto-detect and fill login forms with stored credentials
    const loginResult = await detectAndAutoFillLogin((session as any).page, snapshot.url);
    if (loginResult.detected && loginResult.filled) {
      onProgress({
        step,
        maxSteps,
        status: `✅ Auto-filled and submitted login form for ${new URL(snapshot.url).hostname}`,
        url: snapshot.url,
      });
      console.log('[BrowseAgent] ✅ Auto-filled login form, waiting for redirect...');
      await session.waitFor(2000);
      // Get new snapshot after login
      const newSnapshot = await session.getPageSnapshot();
      if (newSnapshot.url !== snapshot.url) {
        console.log('[BrowseAgent] ✅ Successfully logged in, redirected to:', newSnapshot.url);
      }
    } else if (loginResult.detected && !loginResult.filled) {
      onProgress({
        step,
        maxSteps,
        status: '⚠️ Login form detected but no stored credentials. Please use store_credential tool first.',
        url: snapshot.url,
      });
      console.log('[BrowseAgent] ⚠️ Login form detected but no credentials stored for:', snapshot.url);
    }

    // CAPTCHA detection
    const bodyLower = snapshot.bodyText.toLowerCase();
    const captchaSignals = ['captcha', 'robot', 'are you human', 'ddos-guard', 'cloudflare'];
    if (captchaSignals.some((s) => bodyLower.includes(s)) && snapshot.interactiveElements.length < 5) {
      return {
        success: false,
        url: snapshot.url,
        stepCount: step,
        items: [],
        summary: 'Stopped: the page requires a CAPTCHA or bot-detection challenge that cannot be automated.',
        error: 'CAPTCHA or bot-block detected.',
      };
    }

    // Fix 2: Search page detection and automatic search routing
    const { isSearchPage, query: searchQuery } = detectSearchContext(snapshot, goal);
    
    if (isSearchPage && searchQuery && actionHistory.length < 2 && pendingSearchActions.length === 0) {
      // First time on search page - auto-generate search sequence
      const searchInputIdx = findSearchInput(snapshot);
      if (searchInputIdx !== null) {
        console.log('[BrowseAgent] Auto-generating search sequence for query:', searchQuery);
        pendingSearchActions = generateSearchActions(searchQuery, searchInputIdx);
      }
    }

    step++;
    onProgress({
      step,
      maxSteps,
      status: 'Reading page…',
      url: snapshot.url,
    });

    // Execute pending search actions automatically
    let action: BrowseAction | null = null;
    if (pendingSearchActions.length > 0) {
      action = pendingSearchActions.shift()!;
      console.log('[BrowseAgent] Using auto-generated search action:', action.type);
    } else {
      try {
        action = await llmClient.generateAction(snapshot, goal, actionHistory);
      } catch (err: any) {
        return {
          success: false,
          url: snapshot.url,
          stepCount: step,
          items: [],
          summary: 'Browser agent failed to get next action from AI.',
          error: String(err?.message || err),
        };
      }
    }

    if (!action) {
      // Phase 3: Instead of failing immediately, skip step and retry
      console.warn('[BrowseAgent] LLM returned invalid action, skipping this step and retrying');
      await session.waitFor(500); // Brief wait before retry
      // Loop counter to prevent infinite retry
      const retryKey = '__invalid_action_skip__';
      loopCounters[retryKey] = (loopCounters[retryKey] || 0) + 1;
      if (loopCounters[retryKey] >= 3) {
        return {
          success: false,
          url: snapshot.url,
          stepCount: step,
          items: [],
          summary: 'Browser agent failed to generate valid actions after multiple attempts.',
          error: 'LLM repeatedly failed to generate valid actions.',
        };
      }
      // Continue loop without incrementing step counter (don't burn a step on retries)
      continue;
    }

    const statusText = actionToEnglish(action);
    actionHistory.push(statusText);
    onProgress({ step, maxSteps, status: statusText, url: snapshot.url, action });

    // Loop detection
    const lk = loopKey(action);
    loopCounters[lk] = (loopCounters[lk] || 0) + 1;
    if (loopCounters[lk] >= 3) {
      return {
        success: false,
        url: snapshot.url,
        stepCount: step,
        items: [],
        summary: `Stopped: detected a loop — the same action repeated without progress.`,
        error: 'Infinite loop detected.',
      };
    }

    // Handle terminal actions
    if (action.type === 'done') {
      if (action.reason === 'CAPTCHA_DETECTED') {
        return {
          success: false,
          url: snapshot.url,
          stepCount: step,
          items: [],
          summary: 'Stopped: a CAPTCHA challenge was detected.',
          error: 'CAPTCHA detected.',
        };
      }
      onProgress({ step, maxSteps, status: 'Extracting results…', url: snapshot.url });
      const { items, summary } = await llmClient.extractResults(snapshot, goal);
      return { success: true, url: snapshot.url, stepCount: step, items, summary };
    }

    if (action.type === 'extract') {
      onProgress({ step, maxSteps, status: 'Extracting results…', url: snapshot.url });
      const { items, summary } = await llmClient.extractResults(snapshot, goal);
      return { success: true, url: snapshot.url, stepCount: step, items, summary };
    }

    // Execute the action (Phase 6-7: Enhanced validation and execution)
    console.log('[BrowseAgent] Executing action:', action.type);
    try {
      const result = await executeValidatedAction(action, snapshot, session);
      
      if (!result.success) {
        console.error('[BrowseAgent] Action execution failed:', result.error);
        return {
          success: false,
          url: snapshot.url,
          stepCount: step,
          items: [],
          summary: `Stopped: action failed — ${result.error || 'Unknown error'}`,
          error: result.error || 'Action execution failed',
        };
      }
      
      console.log('[BrowseAgent] ✅ Action executed successfully:', result.message);
    } catch (err: any) {
      const msg = String(err?.message || err);
      console.error('[BrowseAgent] Action execution exception:', msg);
      return {
        success: false,
        url: snapshot.url,
        stepCount: step,
        items: [],
        summary: `Stopped: an action failed — ${msg}`,
        error: msg,
      };
    }

    if (action.type === 'goto') {
      await session.waitFor(600);
    }
  }

  // maxSteps reached — do final extraction
  const finalSnapshot = await session.getPageSnapshot();
  onProgress({ step, maxSteps, status: 'Extracting results (step limit reached)…', url: finalSnapshot.url });
  const { items, summary } = await llmClient.extractResults(finalSnapshot, goal);
  return {
    success: items.length > 0,
    url: finalSnapshot.url,
    stepCount: step,
    items,
    summary: summary || 'Reached the step limit.',
    error: items.length === 0 ? `Step limit (${maxSteps}) reached without fully completing the goal.` : undefined,
  };
}
