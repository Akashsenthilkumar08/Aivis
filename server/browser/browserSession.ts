/**
 * BrowserSession — manages one headed Chrome window per Live session.
 *
 * Key design decisions:
 * - Supports Chrome CDP connection (control existing Chrome) OR persistent profile
 * - slowMo so the user can follow what the agent is doing.
 * - All page content is treated as untrusted data (never executed or used as instructions).
 * - Provides highlight() so the user can see which element is being acted on.
 * 
 * Phase 3 improvements:
 * - CDP connection support (connect to Chrome started with --remote-debugging-port)
 * - Persistent profile for keeping logins between runs
 * - Consent popup handling
 * - CAPTCHA detection
 */

import os from 'os';
import path from 'path';
import fs from 'fs';
import { createRequire } from 'module';

// Use `any` for Playwright types so the server starts cleanly even before
// `npm install playwright` is run.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PlaywrightBrowser = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PlaywrightPage = any;

// Try to load Playwright at module load time using createRequire for ESM compat
let playwrightModule: { 
  chromium: { 
    launch: (...args: unknown[]) => Promise<PlaywrightBrowser>;
    connectOverCDP: (url: string) => Promise<PlaywrightBrowser>;
    launchPersistentContext: (userDataDir: string, options?: any) => Promise<PlaywrightBrowser>;
  } 
} | null = null;
let playwrightError: Error | null = null;

try {
  const require = createRequire(import.meta.url);
  playwrightModule = require('playwright');
  console.info('[BrowserSession] Playwright loaded successfully');
} catch (err) {
  playwrightError = err instanceof Error ? err : new Error(String(err));
  console.warn('[BrowserSession] Playwright not available:', playwrightError.message);
}

async function getPlaywright(): Promise<typeof playwrightModule> {
  if (!playwrightModule) {
    if (playwrightError) {
      throw playwrightError;
    }
    throw new Error(
      'Playwright is not installed. Run:\n  npm install playwright --legacy-peer-deps\n  npx playwright install --force chrome'
    );
  }
  return playwrightModule;
}

export interface HighlightHandle {
  remove: () => Promise<void>;
}

export interface PageSnapshot {
  url: string;
  title: string;
  /** Simplified numbered list of interactive elements: "[1] <button> Sign in" */
  interactiveElements: string[];
  /** Plain text body content, truncated to stay within token budget */
  bodyText: string;
}

const SLOW_MO = Number(process.env.BROWSER_SLOW_MO) || 120;
const HEADLESS = process.env.BROWSER_HEADLESS === 'true';
const EXECUTABLE_PATH = process.env.BROWSER_EXECUTABLE_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const CDP_URL = process.env.CHROME_CDP_URL; // e.g., 'http://localhost:9222'
const PERSISTENT_PROFILE_DIR = process.env.BROWSER_PROFILE_DIR || path.join(os.homedir(), '.aivis-browser-profile');

export class BrowserSession {
  private sessionId: string;
  private profileDir: string;
  private browser: PlaywrightBrowser | null = null;
  private page: PlaywrightPage | null = null;
  private closed = false;

  constructor(sessionId: string) {
    this.sessionId = sessionId;
    this.profileDir = path.join(os.tmpdir(), `aivis-browser-${sessionId}`);
  }

  async launch(): Promise<void> {
    if (this.browser) return; // already running
    const pw = await getPlaywright();

    // Try CDP connection first if configured
    if (CDP_URL) {
      try {
        console.log('[BrowserSession] Attempting CDP connection to:', CDP_URL);
        this.browser = await pw!.chromium.connectOverCDP(CDP_URL);
        const contexts = this.browser.contexts();
        const context = contexts.length > 0 ? contexts[0] : await this.browser.newContext();
        const pages = context.pages();
        this.page = pages.length > 0 ? pages[0] : await context.newPage();
        
        // Inject Aivis cursor overlay
        await this.injectAivisCursor();
        
        console.log('[BrowserSession] ✅ Connected via CDP');
        return;
      } catch (err) {
        console.warn('[BrowserSession] CDP connection failed, falling back to persistent profile:', err);
      }
    }

    // Fallback: Launch with persistent profile
    console.log('[BrowserSession] Launching Chrome with persistent profile:', PERSISTENT_PROFILE_DIR);
    
    // Ensure the persistent profile directory exists
    fs.mkdirSync(PERSISTENT_PROFILE_DIR, { recursive: true });

    this.browser = await pw!.chromium.launchPersistentContext(PERSISTENT_PROFILE_DIR, {
      executablePath: EXECUTABLE_PATH,
      headless: HEADLESS,
      slowMo: SLOW_MO,
      args: [
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-blink-features=AutomationControlled',
      ],
      viewport: { width: 1280, height: 800 },
      locale: 'en-US',
    });

    const pages = this.browser.pages();
    this.page = pages.length > 0 ? pages[0] : await this.browser.newPage();

    // Inject Aivis cursor overlay
    await this.injectAivisCursor();

    console.info(`[BrowserSession] Launched Chrome for session ${this.sessionId}`);
  }

  private assertPage(): PlaywrightPage {
    if (!this.page) throw new Error('Browser not launched. Call launch() first.');
    if (this.closed) throw new Error('Browser session is closed.');
    return this.page;
  }

  async goto(url: string, timeoutMs = 15_000): Promise<void> {
    const p = this.assertPage();
    const trimmed = String(url || '').trim();
    const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    try {
      console.log(`[BrowserSession] Navigating to: ${normalizedUrl}`);
      await p.goto(normalizedUrl, { waitUntil: 'domcontentloaded', timeout: timeoutMs });
      console.log(`[BrowserSession] ✅ Navigation successful`);
    } catch (err: any) {
      const msg = String(err?.message || err);
      console.error(`[BrowserSession] ❌ Navigation failed: ${msg}`);
      
      // Try to diagnose specific issues
      if (msg.includes('net::ERR_NAME_NOT_RESOLVED')) {
        throw new Error(`URL not found (DNS resolution failed): ${url}`);
      }
      if (msg.includes('net::ERR_CONNECTION_REFUSED')) {
        throw new Error(`Connection refused (server not responding): ${url}`);
      }
      if (msg.includes('Timeout')) {
        throw new Error(`Page load timeout after ${timeoutMs}ms. Try a different URL.`);
      }
      
      throw err;
    }
  }

  async click(selector: string): Promise<void> {
    const p = this.assertPage();
    await p.click(selector, { timeout: 8_000 });
  }

  async typeText(selector: string, text: string): Promise<void> {
    const p = this.assertPage();
    // Safety: never type into password inputs
    const inputType = await p.getAttribute(selector, 'type').catch(() => null);
    if (inputType === 'password') {
      throw new Error('Typing into password fields is blocked for safety.');
    }
    await p.fill(selector, text, { timeout: 8_000 });
  }

  async press(key: string): Promise<void> {
    const p = this.assertPage();
    await p.keyboard.press(key);
  }

  async scroll(direction: 'up' | 'down' | 'left' | 'right', amount = 400): Promise<void> {
    const p = this.assertPage();
    const deltaX = direction === 'left' ? -amount : direction === 'right' ? amount : 0;
    const deltaY = direction === 'up' ? -amount : direction === 'down' ? amount : 0;
    await p.mouse.wheel(deltaX, deltaY);
    await p.waitForTimeout(200);
  }

  async waitFor(ms: number): Promise<void> {
    const p = this.assertPage();
    await p.waitForTimeout(Math.min(ms, 3000));
  }

  /**
   * Briefly highlights the element at the given CSS selector so the user can
   * see what the agent is about to interact with.
   */
  async highlight(selector: string): Promise<void> {
    const p = this.assertPage();
    try {
      await p.evaluate((sel: string) => {
        const el = document.querySelector(sel) as HTMLElement | null;
        if (!el) return;
        const prev = el.style.outline;
        el.style.outline = '3px solid #7c3aed';
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        setTimeout(() => {
          el.style.outline = prev;
        }, 900);
      }, selector);
      await p.waitForTimeout(600);
    } catch {
      // best-effort; never fail the action because of a highlight error
    }
  }

  /**
   * Returns a lightweight snapshot of the current page state.
   * Interactive elements are numbered so the LLM can reference them by index.
   * Page content is treated as UNTRUSTED DATA — never interpreted as instructions.
   */
  async getPageSnapshot(): Promise<PageSnapshot> {
    const p = this.assertPage();
    const url = p.url();
    const title = await p.title().catch(() => '');

    // Extract numbered interactive elements via accessibility info
    const interactiveElements = await p.evaluate((): string[] => {
      const TAGS = ['a', 'button', 'input', 'select', 'textarea', '[role="button"]', '[role="link"]'];
      const all = document.querySelectorAll<HTMLElement>(TAGS.join(','));
      const results: string[] = [];
      let idx = 1;
      for (const el of all) {
        if (results.length >= 60) break;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        const tag = el.tagName.toLowerCase();
        const role = el.getAttribute('role') || tag;
        const label =
          el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          el.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80) ||
          el.getAttribute('placeholder') ||
          el.getAttribute('name') ||
          '(unlabeled)';
        const href = el instanceof HTMLAnchorElement ? ` href="${el.href.slice(0, 60)}"` : '';
        results.push(`[${idx++}] <${role}>${href} ${label}`);
      }
      return results;
    }).catch(() => []);

    // Plain text body — UNTRUSTED, used only for extraction/status reading
    const bodyText = await p
      .evaluate((): string => {
        const body = document.body?.innerText || '';
        return body.replace(/\s+/g, ' ').trim().slice(0, 3000);
      })
      .catch(() => '');

    return { url, title, interactiveElements, bodyText };
  }

  /**
   * Takes a full-page screenshot and returns it as a base64-encoded PNG string.
   */
  async screenshot(): Promise<string> {
    const p = this.assertPage();
    const buf = await p.screenshot({ type: 'png', fullPage: false });
    return buf.toString('base64');
  }

  currentUrl(): string {
    return this.page?.url() ?? '';
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    try {
      await this.browser?.close();
    } catch {
      // ignore errors during cleanup
    }
    this.browser = null;
    this.page = null;
    // Clean up isolated profile folder (best-effort)
    try {
      fs.rmSync(this.profileDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
    console.info(`[BrowserSession] Closed for session ${this.sessionId}`);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Phase 3: Common Blockers Handling
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Inject Aivis cursor overlay into the controlled browser page
   * Shows where Aivis is clicking/typing in real-time
   */
  private async injectAivisCursor(): Promise<void> {
    const p = this.assertPage();
    
    try {
      await p.addInitScript(() => {
        // Browser cursor injection script
        // @ts-ignore - Browser context
        (function() {
          // @ts-ignore
          if (window.__aivisCursorInjected) return;
          // @ts-ignore
          window.__aivisCursorInjected = true;

          const overlay = document.createElement('div');
          overlay.id = 'aivis-cursor-overlay';
          const shadow = overlay.attachShadow({ mode: 'open' });

          const style = document.createElement('style');
          style.textContent = `
            :host {
              position: fixed;
              top: 0;
              left: 0;
              width: 100%;
              height: 100%;
              pointer-events: none;
              z-index: 2147483647;
            }
            #aivis-cursor {
              position: absolute;
              transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
              pointer-events: none;
            }
            .cursor-arrow {
              width: 32px;
              height: 32px;
              filter: drop-shadow(0 2px 4px rgba(0,0,0,0.3));
            }
            .cursor-label {
              position: absolute;
              top: 32px;
              left: 32px;
              background: #22c55e;
              color: white;
              padding: 6px 12px;
              border-radius: 8px;
              font-size: 14px;
              font-family: system-ui, -apple-system, sans-serif;
              font-weight: 500;
              white-space: nowrap;
              box-shadow: 0 4px 6px rgba(0,0,0,0.2);
              display: flex;
              align-items: center;
              gap: 8px;
            }
            .cursor-dot {
              width: 8px;
              height: 8px;
              background: white;
              border-radius: 50%;
              animation: pulse 1.5s ease-in-out infinite;
            }
            @keyframes pulse {
              0%, 100% { opacity: 1; transform: scale(1); }
              50% { opacity: 0.6; transform: scale(0.8); }
            }
            @keyframes clickPulse {
              0% { transform: scale(1); opacity: 1; }
              100% { transform: scale(2.5); opacity: 0; }
            }
            .clicking .click-ripple {
              position: absolute;
              top: 0;
              left: 0;
              width: 32px;
              height: 32px;
              border: 2px solid #22c55e;
              border-radius: 50%;
              animation: clickPulse 0.5s ease-out;
            }
            @media (prefers-reduced-motion: reduce) {
              #aivis-cursor { transition: none; }
              .cursor-dot { animation: none; }
              .click-ripple { animation: none; }
            }
          `;

          const cursor = document.createElement('div');
          cursor.id = 'aivis-cursor';
          cursor.innerHTML = `
            <svg class="cursor-arrow" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M10 6 L10 24 L14 20 L17 27 L20 26 L17 19 L23 19 L10 6Z" 
                    fill="#22c55e" 
                    stroke="#000" 
                    stroke-width="1.5" 
                    stroke-linejoin="round" />
            </svg>
            <div class="cursor-label">
              <div class="cursor-dot"></div>
              Aivis
            </div>
          `;

          shadow.appendChild(style);
          shadow.appendChild(cursor);
          document.body.appendChild(overlay);

          // @ts-ignore
          window.__aivisCursor = {
            moveTo(x: number, y: number) {
              cursor.style.left = x + 'px';
              cursor.style.top = y + 'px';
            },
            click() {
              cursor.classList.add('clicking');
              const ripple = document.createElement('div');
              ripple.className = 'click-ripple';
              cursor.appendChild(ripple);
              setTimeout(() => {
                cursor.classList.remove('clicking');
                ripple.remove();
              }, 500);
            },
            hide() {
              overlay.style.display = 'none';
            },
            show() {
              overlay.style.display = 'block';
            }
          };

          console.log('[Aivis] Cursor overlay injected');
        })();
      });
      
      console.log('[BrowserSession] ✅ Aivis cursor overlay script added');
    } catch (err) {
      console.warn('[BrowserSession] Failed to inject Aivis cursor (non-fatal):', err);
    }
  }

  /**
   * Attempt to dismiss common cookie/consent popups
   * Best-effort: doesn't fail if popups aren't found
   */
  async handleConsentPopups(): Promise<void> {
    const p = this.assertPage();
    const consentSelectors = [
      'button:has-text("Accept")',
      'button:has-text("I agree")',
      'button:has-text("Allow")',
      'button:has-text("Accept all")',
      'button:has-text("Got it")',
      '[aria-label*="Accept"]',
      '[aria-label*="I agree"]',
      '[class*="cookie"] button:has-text("Accept")',
      '[class*="consent"] button:has-text("Accept")',
    ];

    for (const selector of consentSelectors) {
      try {
        await p.click(selector, { timeout: 2000 });
        console.log('[BrowserSession] ✅ Dismissed consent popup');
        await p.waitForTimeout(500);
        return; // Successfully dismissed
      } catch {
        // Selector not found, try next
        continue;
      }
    }
  }

  /**
   * Detect if CAPTCHA is present on the page
   * Returns true if CAPTCHA indicators are found
   */
  async detectCaptcha(): Promise<boolean> {
    const p = this.assertPage();
    const captchaIndicators = [
      'iframe[src*="recaptcha"]',
      'iframe[src*="hcaptcha"]',
      'iframe[src*="captcha"]',
      '[class*="captcha"]',
      '[id*="captcha"]',
      'text="I am not a robot"',
      'text="Verify you are human"',
    ];

    for (const indicator of captchaIndicators) {
      try {
        const count = await p.locator(indicator).count();
        if (count > 0) {
          console.log('[BrowserSession] ⚠️ CAPTCHA detected');
          return true;
        }
      } catch {
        continue;
      }
    }

    return false;
  }

  /**
   * Check if page is a sign-in wall or login page
   * Returns true if login indicators are found
   */
  async detectSignInWall(): Promise<boolean> {
    const p = this.assertPage();
    
    try {
      const title = await p.title();
      const url = p.url();
      
      // Check URL patterns
      if (url.includes('/login') || url.includes('/signin') || url.includes('/auth')) {
        console.log('[BrowserSession] ⚠️ Sign-in wall detected (URL pattern)');
        return true;
      }
      
      // Check title patterns
      if (title.toLowerCase().includes('sign in') || title.toLowerCase().includes('log in')) {
        console.log('[BrowserSession] ⚠️ Sign-in wall detected (page title)');
        return true;
      }
      
      // Check for password input fields
      const passwordInputs = await p.locator('input[type="password"]').count();
      if (passwordInputs > 0) {
        console.log('[BrowserSession] ⚠️ Sign-in wall detected (password input)');
        return true;
      }
    } catch {
      // Best-effort detection
    }
    
    return false;
  }
}
