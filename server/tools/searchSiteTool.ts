/**
 * search_site — Direct site search tool for 15+ popular platforms.
 * Opens search URLs directly without browser automation.
 * Supports Unicode (Tamil, Hindi, etc.) via proper URL encoding.
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import type { LiveToolDefinition, ToolContext } from './registry';

const execAsync = promisify(exec);

/**
 * Site search URL templates
 * {QUERY} will be replaced with URL-encoded search query
 */
const SITE_SEARCH_TEMPLATES: Record<string, string> = {
  // Video & Entertainment
  youtube: 'https://www.youtube.com/results?search_query={QUERY}',
  
  // Search Engines
  google: 'https://www.google.com/search?q={QUERY}',
  bing: 'https://www.bing.com/search?q={QUERY}',
  duckduckgo: 'https://duckduckgo.com/?q={QUERY}',
  
  // Knowledge & Reference
  wikipedia: 'https://en.wikipedia.org/w/index.php?search={QUERY}',
  
  // Shopping (India-focused)
  amazon: 'https://www.amazon.in/s?k={QUERY}',
  flipkart: 'https://www.flipkart.com/search?q={QUERY}',
  
  // Development
  github: 'https://github.com/search?q={QUERY}&type=repositories',
  stackoverflow: 'https://stackoverflow.com/search?q={QUERY}',
  
  // Social & Discussion
  reddit: 'https://www.reddit.com/search/?q={QUERY}',
  twitter: 'https://twitter.com/search?q={QUERY}',
  linkedin: 'https://www.linkedin.com/search/results/all/?keywords={QUERY}',
  
  // Content Platforms
  medium: 'https://medium.com/search?q={QUERY}',
  quora: 'https://www.quora.com/search?q={QUERY}',
  
  // Maps & Location
  maps: 'https://www.google.com/maps/search/{QUERY}',
  
  // Music & Audio
  spotify: 'https://open.spotify.com/search/{QUERY}',
  
  // Visual Content
  pinterest: 'https://www.pinterest.com/search/pins/?q={QUERY}',
  
  // News
  news: 'https://news.google.com/search?q={QUERY}',
};

/**
 * Site aliases for natural language input
 */
const SITE_ALIASES: Record<string, string> = {
  // YouTube variants
  yt: 'youtube',
  'you tube': 'youtube',
  
  // Google variants
  'google.com': 'google',
  
  // Wikipedia variants
  wiki: 'wikipedia',
  'wikipedia.org': 'wikipedia',
  
  // Amazon variants
  'amazon.in': 'amazon',
  'amazon.com': 'amazon',
  
  // GitHub variants
  git: 'github',
  'github.com': 'github',
  
  // Stack Overflow variants
  so: 'stackoverflow',
  'stack overflow': 'stackoverflow',
  'stack-overflow': 'stackoverflow',
  
  // Reddit variants
  'reddit.com': 'reddit',
  
  // Twitter variants
  x: 'twitter',
  'x.com': 'twitter',
  'twitter.com': 'twitter',
  
  // LinkedIn variants
  'linkedin.com': 'linkedin',
  
  // Maps variants
  'google maps': 'maps',
  'gmaps': 'maps',
  
  // Spotify variants
  'spotify.com': 'spotify',
};

/**
 * Normalize site name using aliases
 */
function normalizeSiteName(site: string): string {
  const lower = site.toLowerCase().trim();
  return SITE_ALIASES[lower] || lower;
}

/**
 * Open URL in default browser (cross-platform)
 */
async function openUrl(url: string): Promise<void> {
  const platform = process.platform;
  if (platform === 'linux' && !process.env.DISPLAY) {
    return;
  }

  try {
    if (platform === 'win32') {
      await execAsync(`start "" "${url}"`, { timeout: 5000 });
    } else if (platform === 'darwin') {
      await execAsync(`open "${url}"`, { timeout: 5000 });
    } else {
      await execAsync(`xdg-open "${url}"`, { timeout: 5000 });
    }
  } catch (err: any) {
    if (platform === 'linux') return;
    throw new Error(`Failed to open URL: ${err.message}`);
  }
}

export const searchSiteTool: LiveToolDefinition = {
  name: 'search_site',
  description:
    'Search a specific website directly. Fast and reliable — no browser automation needed. ' +
    'Supports: YouTube, Google, Wikipedia, Amazon, Flipkart, GitHub, Stack Overflow, Reddit, ' +
    'Twitter, LinkedIn, Medium, Quora, Maps, Spotify, Pinterest, and News. ' +
    'Works with English, Tamil, Hindi, and other Unicode text.',
  riskLevel: 'safe',
  parameters: {
    site: {
      type: 'string',
      description:
        'Which site to search. Options: youtube, google, bing, wikipedia, amazon, flipkart, ' +
        'github, stackoverflow, reddit, twitter, linkedin, medium, quora, maps, spotify, ' +
        'pinterest, news. Aliases work too (e.g., "wiki", "yt", "so").',
      required: true,
      maxLength: 50,
    },
    query: {
      type: 'string',
      description:
        'What to search for. Supports Unicode (Tamil, Hindi, etc.). ' +
        'Examples: "wireless earbuds under 2000", "தமிழ் படம்", "React hooks tutorial"',
      required: true,
      maxLength: 300,
    },
  },
  timeoutMs: 10_000,

  async handler(args, ctx: ToolContext) {
    const rawSite = String(args.site || '').trim();
    const query = String(args.query || '').trim();

    if (!rawSite || !query) {
      return {
        ok: false,
        error: 'Both site and query are required.',
        example: 'Usage: search_site(site="wikipedia", query="Chola dynasty")',
      };
    }

    // Normalize site name
    const site = normalizeSiteName(rawSite);

    // Check if site is supported
    if (!SITE_SEARCH_TEMPLATES[site]) {
      const availableSites = Object.keys(SITE_SEARCH_TEMPLATES)
        .slice(0, 10)
        .join(', ');
      return {
        ok: false,
        error: `Site "${rawSite}" is not supported.`,
        availableSites: availableSites + ', ...',
        suggestion: 'Try: youtube, google, wikipedia, amazon, github, stackoverflow, etc.',
      };
    }

    // Build search URL with proper encoding (supports Unicode)
    const template = SITE_SEARCH_TEMPLATES[site];
    const encodedQuery = encodeURIComponent(query);
    const searchUrl = template.replace('{QUERY}', encodedQuery);

    // Emit progress
    ctx.clientEmit({
      type: 'tool_progress',
      message: `Opening ${site} search for: ${query}`,
    });

    // Open URL
    try {
      await openUrl(searchUrl);

      return {
        ok: true,
        site,
        query,
        url: searchUrl,
        message: `Opened ${site} search results for: ${query}`,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: `Failed to open ${site}: ${err.message}`,
        url: searchUrl,
        suggestion: `Copy this URL and open manually: ${searchUrl}`,
      };
    }
  },
};
