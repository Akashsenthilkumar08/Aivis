/**
 * browse_web — Live tool that opens a headed Chrome window and drives it
 * toward a goal, streaming progress events to the client on every step.
 *
 * riskLevel:
 *   - "safe" for allowlisted domains (devpost.com, google.com, wikipedia.org, github.com + extras)
 *   - "needs_confirmation" for any other domain
 *
 * The riskLevel is computed dynamically in a wrapper so the actual tool
 * handler always runs after the domain check is settled.
 */

import type { LiveToolDefinition, ToolContext } from './registry';
import { BrowserSession } from '../browser/browserSession';
import { runBrowseGoal } from '../browser/agentLoop';
import { selectBestLLMClient } from '../browser/llmClients';
import { executeWithFallback } from './fallbackChain';
import { detectCancelCommand, cancelTask, createCancellationToken, cancelBrowserAction } from '../browser/taskCancellation';
import { getBrowserPage } from '../browser/browserManager';

// Domain allowlist — extend via BROWSER_ALLOWED_DOMAINS env var (comma-separated)
const DEFAULT_ALLOWED = new Set([
  'devpost.com',
  'google.com',
  'wikipedia.org',
  'github.com',
  'news.ycombinator.com',
  'reddit.com',
  'stackoverflow.com',
  'youtube.com',
  'amazon.com',
  'linkedin.com',
  'medium.com',
  'quora.com',
]);

function buildAllowlist(): Set<string> {
  const extra = (process.env.BROWSER_ALLOWED_DOMAINS || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return new Set([...DEFAULT_ALLOWED, ...extra]);
}

function extractDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return null;
  }
}

const BROWSE_TIMEOUT_MS = Number(process.env.BROWSE_TIMEOUT_MS) || 120_000; // 2 min

/**
 * We keep a module-level Map from sessionId → BrowserSession so the relay
 * can close sessions on teardown, and so consecutive calls within the same
 * Live session reuse the same window.
 */
const sessionBrowsers = new Map<string, BrowserSession>();

export function getBrowserForSession(sessionId: string): BrowserSession {
  let b = sessionBrowsers.get(sessionId);
  if (!b) {
    b = new BrowserSession(sessionId);
    sessionBrowsers.set(sessionId, b);
  }
  return b;
}

export async function closeBrowserForSession(sessionId: string): Promise<void> {
  const b = sessionBrowsers.get(sessionId);
  if (b) {
    sessionBrowsers.delete(sessionId);
    await b.close().catch(() => {});
  }
}

export const browseWebTool: LiveToolDefinition = {
  name: 'browse_web',
  description:
    'Open a real Chrome browser window ONLY for multi-step clicking, typing, form interaction, or structured data extraction. ' +
    'NEVER use browse_web for YouTube search/play (use play_youtube instead) or simple site searches (use search_site instead). ' +
    'Streams progress events to the user as it works. ' +
    'Allowlisted (safe) domains: devpost.com, google.com, wikipedia.org, github.com. ' +
    'Other domains require user confirmation.',
  // Default to needs_confirmation; the relay overrides to 'safe' after domain check below
  riskLevel: 'needs_confirmation',
  parameters: {
    goal: {
      type: 'string',
      description: 'What to accomplish in the browser (e.g. "find open hackathons on Devpost").',
      required: true,
      maxLength: 500,
    },
    start_url: {
      type: 'string',
      description: 'Optional starting URL. If omitted, the agent decides the best URL for the goal.',
      required: false,
      maxLength: 500,
    },
    max_steps: {
      type: 'number',
      description: 'Maximum number of browser actions (default 15, max 25).',
      required: false,
    },
  },
  timeoutMs: BROWSE_TIMEOUT_MS + 10_000, // tool timeout slightly larger than loop timeout

  async handler(args, ctx: ToolContext) {
    const goal = String(args.goal || '').trim();
    
    // ⏹️ CANCEL CHECK: If goal is a stop command, cancel any running task
    if (detectCancelCommand(goal)) {
      console.log('[BrowseWeb] ⏹️ Stop command detected');
      
      try {
        const page = await getBrowserPage();
        await cancelBrowserAction(page);
      } catch (err) {
        console.debug('[BrowseWeb] Could not cancel browser action:', err);
      }
      
      // Cancel any active task for this session
      cancelTask(ctx.sessionId, 'user_requested');
      
      ctx.clientEmit({
        type: 'browser_progress',
        step: 0,
        maxSteps: 0,
        status: 'Task stopped by user',
        url: '',
      });
      
      return {
        ok: false,
        error: 'Task stopped by user',
        stopped: true,
      };
    }

    const rawStartUrl = args.start_url ? String(args.start_url).trim() : undefined;
    const startUrl = rawStartUrl
      ? (/^https?:\/\//i.test(rawStartUrl) ? rawStartUrl : `https://${rawStartUrl}`)
      : undefined;
    const maxSteps = Math.min(25, Math.max(3, Number(args.max_steps) || 15));
    const allowlist = buildAllowlist();

    // Domain check
    if (startUrl) {
      const domain = extractDomain(startUrl);
      if (domain && !allowlist.has(domain) && !allowlist.has(domain.split('.').slice(-2).join('.'))) {
        ctx.clientEmit({
          type: 'browser_progress',
          step: 0,
          maxSteps,
          status: `Opening non-standard domain: ${domain}`,
          url: startUrl,
        });
      }
    }

    // Create cancellation token for this browsing task
    const cancellationSignal = createCancellationToken(ctx.sessionId);

    // Get or create a persistent browser for this session
    const browser = getBrowserForSession(ctx.sessionId);

    // Launch browser with enhanced diagnostics
    try {
      console.log('[BrowseWeb] 🌐 INTERNET KING: Launching browser for session:', ctx.sessionId);
      await browser.launch();
      console.log('[BrowseWeb] ✅ Browser launched successfully');
    } catch (err: any) {
      const msg = String(err?.message || err);
      console.error('[BrowseWeb] ❌ Browser launch failed:', msg);
      
      if (msg.includes('Playwright is not installed') || msg.includes('playwright')) {
        return {
          ok: false,
          error: 'Playwright browser automation library is not installed.',
          setupInstructions:
            'INSTALLATION REQUIRED:\n' +
            '1. Run: npm install playwright --legacy-peer-deps\n' +
            '2. Run: npx playwright install chrome\n' +
            '3. Restart the server\n\n' +
            'Full command:\n' +
            'npm install playwright --legacy-peer-deps && npx playwright install chrome',
        };
      }
      if (msg.includes('Executable doesn') || msg.includes('chrome') || msg.includes('Not installed')) {
        return {
          ok: false,
          error:
            'Chrome browser is not installed or Playwright cannot find it.',
          setupInstructions:
            'FIX:\n' +
            '1. Run: npx playwright install chrome\n' +
            '2. If that fails, manually install Chrome from https://google.com/chrome\n' +
            '3. Set BROWSER_CHANNEL in .env to your Chrome location\n' +
            '4. Restart the server',
        };
      }
      return { ok: false, error: `Browser launch failed: ${msg}`, diagnostic: 'check-installation' };
    }

    // Select the best available LLM
    let llmClient: any;
    try {
      llmClient = await selectBestLLMClient();
    } catch (err: any) {
      return {
        ok: false,
        error: String(err?.message || err),
      };
    }

    // Emit progress events with detailed logging
    const onProgress = (evt: any) => {
      console.log(`[BrowseWeb] Step ${evt.step}/${evt.maxSteps}: ${evt.status}`);
      ctx.clientEmit({
        type: 'browser_progress',
        step: evt.step,
        maxSteps: evt.maxSteps,
        status: evt.status,
        url: evt.url,
        action: evt.action,
      });
    };

    // Run with better error handling and fallback chain
    let result;
    
    // Wrap in fallback chain for automatic error recovery
    const finalResult = await executeWithFallback(
      'browse_web',
      async () => {
        try {
          console.log('[BrowseWeb] 🌐 INTERNET KING: Starting browse goal:', goal);
          result = await runBrowseGoal(
            goal,
            startUrl,
            maxSteps,
            BROWSE_TIMEOUT_MS,
            onProgress,
            browser,
            llmClient,
            cancellationSignal // Pass cancellation signal
          );
          console.log('[BrowseWeb] ✅ Browse goal completed:', result.success);
          
          // Check for specific failure conditions
          if (!result.success) {
            // Handle user cancellation
            if (result.error?.includes('Cancelled') || result.error?.includes('stopped')) {
              return {
                ok: false,
                error: result.error,
                stopped: true,
              };
            }
            
            // Handle CAPTCHA
            if (result.error?.includes('CAPTCHA') || result.error?.includes('captcha')) {
              return {
                ok: false,
                error: 'CAPTCHA detected - cannot proceed without human verification',
                details: result.error,
              };
            }
            
            // Handle timeout
            if (result.error?.includes('timeout') || result.error?.includes('TIMEOUT')) {
              return {
                ok: false,
                error: 'Browser action timed out - page took too long to load',
                details: result.error,
                suggestion: 'The website may be slow or unresponsive. Try a different query.',
              };
            }
            
            // Handle browser crash
            if (result.error?.includes('closed') || result.error?.includes('target page')) {
              return {
                ok: false,
                error: 'Browser session crashed during navigation',
                details: result.error,
                suggestion: 'The browser may have run out of memory. Try a simpler search.',
              };
            }
            
            // Generic failure - let fallback chain handle it
            return {
              ok: false,
              error: result.error || 'Browser automation failed',
              summary: result.summary,
            };
          }
          
          // Success
          return {
            ok: result.success,
            url: result.url,
            stepCount: result.stepCount,
            items: result.items,
            summary: result.summary,
          };
        } catch (err: any) {
          const msg = String(err?.message || err);
          console.error('[BrowseWeb] ❌ Browse goal threw exception:', msg);
          throw err; // Let fallback chain handle exception
        }
      },
      { goal, start_url: startUrl, max_steps: maxSteps },
      ctx.clientEmit
    );

    return finalResult;
  },
};

/**
 * Dynamically determine the riskLevel for a browse_web call based on the start_url.
 * This is called by the relay before dispatching the tool.
 */
export function browseWebRiskLevel(args: Record<string, unknown>): 'safe' | 'needs_confirmation' {
  const startUrl = args.start_url ? String(args.start_url) : null;
  const goal = String(args.goal || '');
  const allowlist = buildAllowlist();

  // Try to infer domain from start_url or from well-known goal keywords
  if (startUrl) {
    const domain = extractDomain(startUrl);
    if (domain) {
      const topTwo = domain.split('.').slice(-2).join('.');
      if (allowlist.has(domain) || allowlist.has(topTwo)) return 'safe';
      return 'needs_confirmation';
    }
  }

  // If no explicit URL, check if the goal mentions an allowlisted domain
  for (const domain of allowlist) {
    if (goal.toLowerCase().includes(domain)) return 'safe';
  }

  return 'needs_confirmation';
}
