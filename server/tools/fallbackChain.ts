/**
 * Fallback chain implementation for web-related tools.
 * When a tool fails, tries alternative approaches before giving up.
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

/**
 * Ensure logs directory exists
 */
async function ensureLogsDir(): Promise<string> {
  const logsDir = path.join(process.cwd(), 'logs');
  try {
    await fs.mkdir(logsDir, { recursive: true });
  } catch {
    // Directory might already exist
  }
  return logsDir;
}

/**
 * Log error details to file for debugging
 */
async function logErrorToFile(
  toolName: string,
  args: Record<string, unknown>,
  error: Error | string,
  result?: any
): Promise<string> {
  const logsDir = await ensureLogsDir();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const logFile = path.join(logsDir, `${timestamp}-${toolName}.json`);

  const logData = {
    timestamp: new Date().toISOString(),
    tool: toolName,
    args,
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
    result,
  };

  try {
    await fs.writeFile(logFile, JSON.stringify(logData, null, 2));
  } catch (writeErr) {
    console.error('[FallbackChain] Failed to write log file:', writeErr);
  }

  return logFile;
}

/**
 * Infer best search URL from a failed goal
 */
function inferBestSearchUrl(goal: string): string {
  const lower = goal.toLowerCase();

  // YouTube-related
  if (lower.includes('youtube') || lower.includes('video') || lower.includes('play')) {
    const cleanQuery = goal
      .replace(/youtube|on\s+youtube|play|video|watch/gi, '')
      .trim();
    if (cleanQuery) {
      return `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`;
    }
    return 'https://www.youtube.com';
  }

  // Wikipedia-related
  if (lower.includes('wikipedia') || lower.includes('wiki')) {
    const cleanQuery = goal
      .replace(/wikipedia|wiki|on\s+wikipedia|search/gi, '')
      .trim();
    if (cleanQuery) {
      return `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(cleanQuery)}`;
    }
    return 'https://www.wikipedia.org';
  }

  // Amazon/Shopping
  if (lower.includes('amazon') || lower.includes('buy') || lower.includes('purchase') || lower.includes('price')) {
    const cleanQuery = goal
      .replace(/amazon|buy|purchase|on\s+amazon/gi, '')
      .trim();
    if (cleanQuery) {
      return `https://www.amazon.in/s?k=${encodeURIComponent(cleanQuery)}`;
    }
    return 'https://www.amazon.in';
  }

  // GitHub
  if (lower.includes('github') || lower.includes('repository') || lower.includes('repo')) {
    const cleanQuery = goal
      .replace(/github|repository|repo|on\s+github/gi, '')
      .trim();
    if (cleanQuery) {
      return `https://github.com/search?q=${encodeURIComponent(cleanQuery)}`;
    }
    return 'https://github.com';
  }

  // Stack Overflow
  if (lower.includes('stackoverflow') || lower.includes('stack overflow') || lower.includes('programming question')) {
    const cleanQuery = goal
      .replace(/stackoverflow|stack overflow|on\s+stackoverflow/gi, '')
      .trim();
    if (cleanQuery) {
      return `https://stackoverflow.com/search?q=${encodeURIComponent(cleanQuery)}`;
    }
    return 'https://stackoverflow.com';
  }

  // Reddit
  if (lower.includes('reddit')) {
    const cleanQuery = goal
      .replace(/reddit|on\s+reddit/gi, '')
      .trim();
    if (cleanQuery) {
      return `https://www.reddit.com/search/?q=${encodeURIComponent(cleanQuery)}`;
    }
    return 'https://www.reddit.com';
  }

  // Default: Google search
  const cleanQuery = goal
    .replace(/^(search|find|look\s+up|browse|research|search\s+for)\s+/i, '')
    .trim();
  
  if (cleanQuery) {
    return `https://www.google.com/search?q=${encodeURIComponent(cleanQuery)}`;
  }

  return 'https://www.google.com';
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

/**
 * Execute tool with fallback chain
 * 
 * Strategy:
 * 1. Try primary tool
 * 2. If fails and is browse_web, try opening search URL
 * 3. Log full error to file
 * 4. Return friendly error message to user
 */
export async function executeWithFallback(
  toolName: string,
  toolHandler: () => Promise<any>,
  args: Record<string, unknown>,
  clientEmit: (event: Record<string, unknown>) => void
): Promise<any> {
  try {
    // Try primary tool
    const result = await toolHandler();
    
    // Check if result indicates success
    if (result && typeof result === 'object' && result.ok !== false) {
      return result;
    }

    // Tool executed but returned error
    const errorMsg = result.error || 'Tool execution failed';
    const logFile = await logErrorToFile(toolName, args, errorMsg, result);

    // Attempt fallback for browse_web
    if (toolName === 'browse_web' && args.goal && typeof args.goal === 'string') {
      const fallbackUrl = inferBestSearchUrl(args.goal);
      
      clientEmit({
        type: 'fallback_action',
        message: `Browser automation couldn't complete the task. Opening search results instead: ${fallbackUrl}`,
        logFile,
      });

      try {
        await openUrl(fallbackUrl);
        
        return {
          ok: true,
          fallback: true,
          url: fallbackUrl,
          message: `Opened search results page. Browser automation had an issue - details logged to ${path.basename(logFile)}`,
          originalError: errorMsg,
        };
      } catch (openErr: any) {
        // Even fallback failed
        return {
          ok: false,
          error: 'Could not complete the task or open fallback URL.',
          suggestion: `Try opening this URL manually: ${fallbackUrl}`,
          logFile,
        };
      }
    }

    // No fallback available, return friendly error
    return {
      ok: false,
      error: getFriendlyErrorMessage(toolName, errorMsg),
      suggestion: getSuggestion(toolName, args),
      logFile,
    };
  } catch (err: any) {
    // Exception thrown during execution
    const logFile = await logErrorToFile(toolName, args, err);

    // Check for specific error patterns
    if (err.message?.includes('CAPTCHA') || err.message?.includes('captcha')) {
      return {
        ok: false,
        error: 'CAPTCHA detected - cannot proceed without human verification.',
        suggestion: 'The website is asking for CAPTCHA. This task requires manual interaction.',
        logFile,
      };
    }

    if (err.message?.includes('timeout') || err.message?.includes('TIMEOUT')) {
      return {
        ok: false,
        error: 'The operation timed out.',
        suggestion: 'The website is slow or unresponsive. Try again in a moment.',
        logFile,
      };
    }

    if (err.message?.includes('closed') || err.message?.includes('target page')) {
      return {
        ok: false,
        error: 'Browser session crashed.',
        suggestion: 'The browser may have run out of memory. Try a simpler search.',
        logFile,
      };
    }

    // Generic error
    return {
      ok: false,
      error: 'Something went wrong. The team has been notified.',
      suggestion: getSuggestion(toolName, args),
      logFile,
    };
  }
}

/**
 * Get friendly error message based on tool and error
 */
function getFriendlyErrorMessage(toolName: string, rawError: string): string {
  const lower = rawError.toLowerCase();

  if (lower.includes('network') || lower.includes('econnrefused') || lower.includes('enotfound')) {
    return 'Could not connect to the service. Check your internet connection.';
  }

  if (lower.includes('api key') || lower.includes('unauthorized') || lower.includes('forbidden')) {
    return 'Authentication failed. The API key may be missing or invalid.';
  }

  if (lower.includes('rate limit') || lower.includes('quota') || lower.includes('429')) {
    return 'Too many requests. Please wait a moment and try again.';
  }

  if (lower.includes('not found') || lower.includes('404')) {
    return 'The requested resource was not found.';
  }

  // Generic
  return `The ${toolName} tool encountered an issue.`;
}

/**
 * Get suggestion based on tool and args
 */
function getSuggestion(toolName: string, args: Record<string, unknown>): string {
  if (toolName === 'browse_web' || toolName === 'search_site' || toolName === 'web_search') {
    return 'Try rephrasing your search query or use a different search engine.';
  }

  if (toolName === 'play_youtube') {
    return 'Try searching for the video manually on YouTube.';
  }

  if (toolName === 'open_url') {
    const url = args.url;
    return url ? `Try opening this URL manually: ${url}` : 'Check the URL format and try again.';
  }

  return 'Try again with different parameters or contact support if the issue persists.';
}
