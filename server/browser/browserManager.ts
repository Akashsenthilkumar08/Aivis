/**
 * BrowserManager - Singleton manager for persistent browser sessions
 * Handles crash recovery, session reuse, and cleanup
 * 
 * Goals:
 * - ONE browser context per Aivis instance (not per Live session)
 * - Persistent profile for logged-in sessions
 * - Auto-restart on crash (up to 2 retries)
 * - Clean shutdown with no zombie processes
 */

import path from 'path';
import os from 'os';
import fs from 'fs';
import { createRequire } from 'module';

// Playwright types (using any for pre-install compatibility)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PlaywrightBrowser = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PlaywrightPage = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PlaywrightContext = any;

// Try to load Playwright
let playwrightModule: { 
  chromium: { 
    launch: (...args: unknown[]) => Promise<PlaywrightBrowser>;
    connectOverCDP: (url: string) => Promise<PlaywrightBrowser>;
    launchPersistentContext: (userDataDir: string, options?: any) => Promise<PlaywrightContext>;
  } 
} | null = null;

try {
  const require = createRequire(import.meta.url);
  playwrightModule = require('playwright');
  console.info('[BrowserManager] ✅ Playwright loaded');
} catch (err) {
  console.warn('[BrowserManager] ⚠️ Playwright not available:', err instanceof Error ? err.message : err);
}

// Configuration from environment
const PROFILE_DIR = process.env.BROWSER_PROFILE_DIR || path.join(os.homedir(), '.aivis-browser-profile');
const CDP_URL = process.env.CHROME_CDP_URL?.trim(); // e.g., 'http://localhost:9222'
const USE_CDP = !!CDP_URL;
const HEADLESS = process.env.BROWSER_HEADLESS === 'true';
const SLOW_MO = Number(process.env.BROWSER_SLOW_MO) || 100;
const CHANNEL = process.env.BROWSER_CHANNEL || 'chrome'; // 'chrome' for real Chrome with DRM
const EXECUTABLE_PATH = process.env.BROWSER_EXECUTABLE_PATH;

// Crash recovery
const MAX_RETRIES = 2;
let crashCount = 0;
let lastCrashTime = 0;

export interface BrowserManagerOptions {
  headless?: boolean;
  slowMo?: number;
  channel?: 'chrome' | 'msedge' | 'chromium';
  profileDir?: string;
}

/**
 * Singleton Browser Manager
 */
class BrowserManager {
  private context: PlaywrightContext | null = null;
  private page: PlaywrightPage | null = null;
  private isConnectedViaCDP = false;
  private initPromise: Promise<void> | null = null;
  private shuttingDown = false;

  /**
   * Get or create the singleton browser context
   */
  async getContext(): Promise<PlaywrightContext> {
    if (this.shuttingDown) {
      throw new Error('Browser manager is shutting down');
    }

    if (this.context && !this.isContextClosed()) {
      return this.context;
    }

    // If initialization in progress, wait for it
    if (this.initPromise) {
      await this.initPromise;
      return this.context!;
    }

    // Start new initialization
    this.initPromise = this.initialize();
    await this.initPromise;
    this.initPromise = null;

    return this.context!;
  }

  /**
   * Get or create the singleton page
   */
  async getPage(): Promise<PlaywrightPage> {
    const context = await this.getContext();
    
    if (this.page && !this.isPageClosed()) {
      return this.page;
    }

    // Get existing page or create new
    const pages = context.pages();
    this.page = pages.length > 0 ? pages[0] : await context.newPage();

    // Inject Aivis cursor overlay
    await this.injectAivisCursor(this.page);

    return this.page;
  }

  /**
   * Check if context is still alive
   */
  private isContextClosed(): boolean {
    if (!this.context) return true;
    
    try {
      // Try to access context - will throw if closed
      this.context.pages();
      return false;
    } catch {
      return true;
    }
  }

  /**
   * Check if page is still alive
   */
  private isPageClosed(): boolean {
    if (!this.page) return true;
    
    try {
      // Try to access page - will throw if closed
      this.page.url();
      return false;
    } catch {
      return true;
    }
  }

  /**
   * Initialize browser context (with retry on crash)
   */
  private async initialize(): Promise<void> {
    if (!playwrightModule) {
      throw new Error(
        'Playwright is not installed. Run:\n' +
        '  npm install playwright --legacy-peer-deps\n' +
        '  npx playwright install chrome'
      );
    }

    // Check crash recovery
    const now = Date.now();
    if (now - lastCrashTime < 5000) {
      // Recent crash
      crashCount++;
      if (crashCount > MAX_RETRIES) {
        throw new Error(
          `Browser crashed ${crashCount} times. Giving up. ` +
          'Check Chrome installation or disable DRM content.'
        );
      }
      console.warn(`[BrowserManager] ⚠️ Retry ${crashCount}/${MAX_RETRIES} after crash`);
    } else {
      // Reset counter if crash was long ago
      crashCount = 0;
    }
    lastCrashTime = now;

    try {
      if (USE_CDP) {
        // Connect to existing Chrome via CDP
        await this.connectViaCDP();
      } else {
        // Launch persistent context
        await this.launchPersistent();
      }

      console.log('[BrowserManager] ✅ Browser ready');
    } catch (err: any) {
      console.error('[BrowserManager] ❌ Initialization failed:', err);
      throw this.enhanceError(err);
    }
  }

  /**
   * Connect to existing Chrome via CDP (--remote-debugging-port=9222)
   */
  private async connectViaCDP(): Promise<void> {
    console.log(`[BrowserManager] 🔗 Connecting via CDP: ${CDP_URL}`);
    
    const browser = await playwrightModule!.chromium.connectOverCDP(CDP_URL!);
    const contexts = browser.contexts();
    
    this.context = contexts.length > 0 
      ? contexts[0] 
      : await browser.newContext();
    
    this.isConnectedViaCDP = true;
    
    console.log('[BrowserManager] ✅ Connected via CDP');
  }

  /**
   * Launch persistent context (saves cookies/logins)
   */
  private async launchPersistent(): Promise<void> {
    console.log(`[BrowserManager] 🚀 Launching persistent context: ${PROFILE_DIR}`);
    
    // Ensure profile directory exists
    fs.mkdirSync(PROFILE_DIR, { recursive: true });

    const options: any = {
      headless: HEADLESS,
      slowMo: SLOW_MO,
      channel: CHANNEL, // 'chrome' for real Chrome with Widevine DRM
      viewport: { width: 1280, height: 800 },
      locale: 'en-US',
      args: [
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-blink-features=AutomationControlled',
        '--enable-features=NetworkService,NetworkServiceInProcess',
      ],
      // Handle SSL certificate errors gracefully
      ignoreHTTPSErrors: true,
    };

    // Add executable path if specified
    if (EXECUTABLE_PATH) {
      options.executablePath = EXECUTABLE_PATH;
    }

    this.context = await playwrightModule!.chromium.launchPersistentContext(
      PROFILE_DIR,
      options
    );

    this.isConnectedViaCDP = false;

    console.log(`[BrowserManager] ✅ Persistent context launched (channel: ${CHANNEL})`);
  }

  /**
   * Inject Aivis cursor overlay into page
   */
  private async injectAivisCursor(page: PlaywrightPage): Promise<void> {
    try {
      await page.addInitScript(() => {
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
            }
          `;

          shadow.appendChild(style);
          
          const cursor = document.createElement('div');
          cursor.id = 'aivis-cursor';
          cursor.innerHTML = `
            <svg class="cursor-arrow" viewBox="0 0 24 24" fill="none">
              <path d="M5 3L19 12L12 13.5L8.5 20L5 3Z" fill="#22c55e" stroke="white" stroke-width="1.5"/>
            </svg>
            <div class="cursor-label">Aivis</div>
          `;
          
          shadow.appendChild(cursor);
          document.body?.appendChild(overlay);
        })();
      });
    } catch (err) {
      console.debug('[BrowserManager] Failed to inject cursor (non-critical):', err);
    }
  }

  /**
   * Restart browser after crash (auto-recovery)
   */
  async restart(): Promise<void> {
    console.log('[BrowserManager] 🔄 Restarting browser...');
    
    await this.close().catch(() => {});
    
    this.context = null;
    this.page = null;
    this.initPromise = null;
    
    // Initialize will handle retry logic
    await this.getContext();
  }

  /**
   * Close browser and cleanup
   */
  async close(): Promise<void> {
    this.shuttingDown = true;
    
    try {
      if (this.context && !this.isConnectedViaCDP) {
        // Only close if we launched it (not CDP)
        await this.context.close().catch(() => {});
      }
    } catch (err) {
      console.debug('[BrowserManager] Error during close (expected):', err);
    }
    
    this.context = null;
    this.page = null;
    this.shuttingDown = false;
    
    console.log('[BrowserManager] ✅ Closed');
  }

  /**
   * Clear saved logins (delete profile directory)
   */
  async clearProfile(): Promise<void> {
    console.log('[BrowserManager] 🗑️ Clearing browser profile...');
    
    await this.close();
    
    try {
      if (fs.existsSync(PROFILE_DIR)) {
        fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
        console.log('[BrowserManager] ✅ Profile cleared');
      }
    } catch (err) {
      console.error('[BrowserManager] ❌ Failed to clear profile:', err);
      throw new Error('Failed to clear browser profile. Close Chrome manually and try again.');
    }
  }

  /**
   * Enhance error messages with helpful diagnostics
   */
  private enhanceError(err: Error): Error {
    const msg = err.message || '';
    
    if (msg.includes('Executable doesn') || msg.includes('chrome')) {
      return new Error(
        'Chrome browser not found. Install Chrome or run: npx playwright install chrome'
      );
    }
    
    if (msg.includes('timeout') || msg.includes('TIMEOUT')) {
      return new Error('Browser launch timed out. Chrome may be hung. Close all Chrome windows and try again.');
    }
    
    if (msg.includes('crashed') || msg.includes('closed')) {
      return new Error('Browser crashed. This may happen with DRM content on some systems.');
    }
    
    return err;
  }
}

// Export singleton instance
export const browserManager = new BrowserManager();

/**
 * Get singleton browser context
 */
export async function getBrowserContext(): Promise<PlaywrightContext> {
  return browserManager.getContext();
}

/**
 * Get singleton browser page
 */
export async function getBrowserPage(): Promise<PlaywrightPage> {
  return browserManager.getPage();
}

/**
 * Restart browser (crash recovery)
 */
export async function restartBrowser(): Promise<void> {
  return browserManager.restart();
}

/**
 * Close browser
 */
export async function closeBrowser(): Promise<void> {
  return browserManager.close();
}

/**
 * Clear saved logins
 */
export async function clearBrowserProfile(): Promise<void> {
  return browserManager.clearProfile();
}
