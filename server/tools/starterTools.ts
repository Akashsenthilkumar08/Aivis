import type { LiveToolDefinition, LiveToolRegistry } from './registry';
import { browseWebTool } from './browseWebTool';
import { playYouTubeTool } from './playYouTubeTool';
import { searchSiteTool } from './searchSiteTool';
import { internetKingSearchTool } from './internetKingTool';
import { storeCredentialTool, listCredentialsTool, deleteCredentialTool } from './credentialTool';

const ALLOWED_URL_PROTOCOLS = new Set(['http:', 'https:']);
const BLOCKED_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '169.254.169.254', '[::1]']);

/**
 * Normalize and validate URL
 * Adds https:// if missing, validates format, blocks internal addresses
 */
function normalizeAndValidateUrl(input: string): { ok: true; url: string } | { ok: false; error: string } {
  let rawUrl = input.trim();
  
  // Add https:// if no protocol specified
  if (!/^https?:\/\//i.test(rawUrl)) {
    rawUrl = 'https://' + rawUrl;
  }
  
  try {
    const parsed = new URL(rawUrl);
    
    // Check protocol
    if (!ALLOWED_URL_PROTOCOLS.has(parsed.protocol)) {
      return { ok: false, error: 'Only http:// and https:// URLs are allowed.' };
    }
    
    // Check for blocked internal addresses
    if (BLOCKED_HOSTS.has(parsed.hostname.toLowerCase())) {
      return { ok: false, error: 'Internal or loopback addresses are blocked for safety.' };
    }
    
    // Additional security: block common internal IP ranges
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('172.') ||
      hostname === 'localhost'
    ) {
      return { ok: false, error: 'Internal network addresses are blocked for safety.' };
    }
    
    return { ok: true, url: parsed.toString() };
  } catch (err) {
    return { 
      ok: false, 
      error: 'Invalid URL format. Example: https://example.com or example.com' 
    };
  }
}

function validateExternalUrl(rawUrl: string): { ok: true; url: string } | { ok: false; error: string } {
  return normalizeAndValidateUrl(rawUrl);
}

export const webSearchTool: LiveToolDefinition = {
  name: 'web_search',
  description: 
    'Search the public web for recent information or facts. ' +
    'Opens Google search results page directly. Use this for general queries when you need current information.',
  riskLevel: 'safe',
  parameters: {
    query: {
      type: 'string',
      description: 'Search query keywords (supports Unicode: English, Tamil, Hindi, etc.).',
      required: true,
      maxLength: 300,
    },
  },
  timeoutMs: 10_000,
  async handler(args, ctx) {
    const query = String(args.query || '').trim();
    
    if (!query) {
      return {
        ok: false,
        error: 'Please provide a search query.',
      };
    }

    // Open Google search directly (more reliable than DuckDuckGo API)
    const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    
    ctx.clientEmit({
      type: 'tool_progress',
      message: `Searching web for: ${query}`,
    });

    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const platform = process.platform;
      if (platform === 'win32') {
        await execAsync(`start "" "${searchUrl}"`, { timeout: 5000 });
      } else if (platform === 'darwin') {
        await execAsync(`open "${searchUrl}"`, { timeout: 5000 });
      } else {
        await execAsync(`xdg-open "${searchUrl}"`, { timeout: 5000 });
      }

      return {
        ok: true,
        query,
        url: searchUrl,
        message: `Opened web search results for: ${query}`,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: `Failed to open search: ${err.message}`,
        url: searchUrl,
      };
    }
  },
};

export const openUrlTool: LiveToolDefinition = {
  name: 'open_url',
  description: 
    'Open a URL in the user\'s default browser. ' +
    'Automatically adds https:// if missing. Validates and blocks internal/unsafe URLs.',
  riskLevel: 'safe',
  parameters: {
    url: {
      type: 'string',
      description: 
        'The URL to open. Can be a full URL (https://example.com) or just a domain (example.com). ' +
        'Protocol will be added automatically if missing.',
      required: true,
      maxLength: 1000,
    },
  },
  async handler(args, ctx) {
    const check = validateExternalUrl(String(args.url || ''));
    if (!check.ok) {
      return {
        ok: false,
        error: check.error,
        suggestion: 'Example: "open example.com" or "open https://github.com"',
      };
    }
    
    ctx.clientEmit({
      type: 'tool_progress',
      message: `Opening: ${check.url}`,
    });

    // Open URL in default browser
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const platform = process.platform;
      if (platform === 'win32') {
        await execAsync(`start "" "${check.url}"`, { timeout: 5000 });
      } else if (platform === 'darwin') {
        await execAsync(`open "${check.url}"`, { timeout: 5000 });
      } else if (process.env.DISPLAY) {
        try {
          await execAsync(`xdg-open "${check.url}"`, { timeout: 5000 });
        } catch {
          // Headless Linux / no desktop browser: let client open the URL
        }
      }

      return {
        ok: true,
        opened: true,
        url: check.url,
        message: `Opened: ${check.url}`,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: `Failed to open URL: ${err.message}`,
        url: check.url,
      };
    }
  },
};

export const getCurrentTimeTool: LiveToolDefinition = {
  name: 'get_current_time',
  description: 'Get the current local date, time, and timezone.',
  riskLevel: 'safe',
  parameters: {
    timezone: {
      type: 'string',
      description: 'Optional IANA timezone name (e.g. America/New_York, Asia/Kolkata).',
      required: false,
      maxLength: 80,
    },
  },
  async handler(args) {
    const tz = typeof args.timezone === 'string' && args.timezone ? args.timezone : undefined;
    const now = new Date();
    const formatted = now.toLocaleString('en-US', {
      timeZone: tz,
      dateStyle: 'full',
      timeStyle: 'long',
    });
    return {
      iso: now.toISOString(),
      formatted,
      timezone: tz || Intl.DateTimeFormat().resolvedOptions().timeZone,
    };
  },
};

export const createReminderTool: LiveToolDefinition = {
  name: 'create_reminder',
  description: 'Create a reminder note with a title and due time for the user.',
  riskLevel: 'safe',
  parameters: {
    title: {
      type: 'string',
      description: 'What the reminder is about.',
      required: true,
      maxLength: 200,
    },
    due: {
      type: 'string',
      description: 'When the reminder is due (e.g. "today at 5pm", "tomorrow morning").',
      required: false,
      maxLength: 120,
    },
  },
  async handler(args) {
    return {
      reminderId: `rem_${Date.now()}`,
      title: String(args.title || ''),
      due: String(args.due || 'unspecified'),
      saved: true,
    };
  },
};

export const sendEmailTool: LiveToolDefinition = {
  name: 'send_email',
  description: 'Send an email to a recipient. Requires explicit user confirmation before executing.',
  riskLevel: 'needs_confirmation',
  parameters: {
    to: {
      type: 'string',
      description: 'Recipient email address.',
      required: true,
      maxLength: 254,
    },
    subject: {
      type: 'string',
      description: 'Email subject line.',
      required: true,
      maxLength: 200,
    },
    body: {
      type: 'string',
      description: 'Email body text.',
      required: true,
      maxLength: 2000,
    },
  },
  async handler(args) {
    const to = String(args.to || '');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      throw new Error('Invalid recipient email address.');
    }
    // Safe stub for email integration
    return {
      queued: true,
      stub: true,
      to,
      subject: String(args.subject || ''),
      messageId: `msg_${Date.now()}`,
    };
  },
};

export function registerStarterTools(registry: LiveToolRegistry): void {
  // Fast direct-action & multi-source search tools
  registry.register(internetKingSearchTool);
  registry.register(playYouTubeTool);
  registry.register(searchSiteTool);
  registry.register(webSearchTool);
  registry.register(openUrlTool);
  
  // Browser automation (fallback for complex tasks)
  registry.register(browseWebTool);
  
  // Credential management
  registry.register(storeCredentialTool);
  registry.register(listCredentialsTool);
  registry.register(deleteCredentialTool);
  
  // Utility tools
  registry.register(getCurrentTimeTool);
  registry.register(createReminderTool);
  registry.register(sendEmailTool);
}
