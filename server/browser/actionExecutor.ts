/**
 * Enhanced action executor with validation and smart locators
 * Fixes typing failures and element detection issues
 * Phase 6-7: Validated Actions + Smart Locators
 */

import type { Page } from 'playwright';
import type { ValidatedBrowseAction } from './actionSchema';
import type { PageSnapshot, BrowserSession } from './browserSession';
import {
  findSmartLocator,
  verifyElementExists,
  waitForElement,
  parseElementContext,
} from './playwrightLocators';
import { isSafeAction } from './actionSchema';

export interface ActionResult {
  success: boolean;
  error?: string;
  message?: string;
  metadata?: Record<string, unknown>;
}

// ═══════════════════════════════════════════════════════════════════════════
// ENHANCED ACTION EXECUTION WITH VALIDATION
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Execute a validated browser action with smart locators
 * Returns ActionResult with success status and optional error
 */
export async function executeValidatedAction(
  action: ValidatedBrowseAction,
  snapshot: PageSnapshot,
  session: BrowserSession
): Promise<ActionResult> {
  console.log(`[ActionExecutor] 📌 Executing: ${action.type}`, action);

  // Safety check
  const safetyCheck = isSafeAction(action);
  if (!safetyCheck.safe) {
    console.warn(`[ActionExecutor] ⛔ Blocked unsafe action:`, safetyCheck.reason);
    return {
      success: false,
      error: `Action blocked for safety: ${safetyCheck.reason}`,
    };
  }

  // Get page instance
  const page = (session as any).page as Page;
  if (!page) {
    return { success: false, error: 'Browser page not available' };
  }

  try {
    switch (action.type) {
      case 'goto':
        return await executeGoto(action, page, session);
      
      case 'click':
        return await executeClick(action, snapshot, page, session);
      
      case 'type':
        return await executeType(action, snapshot, page, session);
      
      case 'press':
        return await executePress(action, page, session);
      
      case 'scroll':
        return await executeScroll(action, page, session);
      
      case 'wait':
        return await executeWait(action, page, session);
      
      case 'extract':
        return { success: true, message: 'Extract action - handled by agent loop' };
      
      case 'done':
        return { success: true, message: `Done: ${action.reason}` };
      
      case 'youtube_control':
        return await executeYouTubeControl(action, page);
      
      case 'search_web':
        return await executeSearchWeb(action, page, session);
      
      default:
        // TypeScript exhaustiveness check
        const _exhaustive: never = action;
        return { success: false, error: `Unknown action type: ${(_exhaustive as any).type}` };
    }
  } catch (err: any) {
    const errorMsg = String(err?.message || err);
    console.error(`[ActionExecutor] ❌ Execution failed:`, errorMsg);
    
    return {
      success: false,
      error: `${action.type} failed: ${errorMsg}`,
    };
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// INDIVIDUAL ACTION HANDLERS
// ═══════════════════════════════════════════════════════════════════════════

async function executeGoto(
  action: Extract<ValidatedBrowseAction, { type: 'goto' }>,
  page: Page,
  session: BrowserSession
): Promise<ActionResult> {
  console.log(`[ActionExecutor] 🌐 Navigating to: ${action.url}`);
  
  await session.goto(action.url);
  
  return {
    success: true,
    message: `Navigated to ${action.url}`,
    metadata: { url: action.url },
  };
}

async function executeClick(
  action: Extract<ValidatedBrowseAction, { type: 'click' }>,
  snapshot: PageSnapshot,
  page: Page,
  session: BrowserSession
): Promise<ActionResult> {
  console.log(`[ActionExecutor] 👆 Clicking: ${action.target}`);

  // Find element descriptor from snapshot
  const descriptor = getElementDescriptor(snapshot, action.target);
  
  // Use smart locator to find element
  const locatorResult = await findSmartLocator(page, action.target, descriptor);
  
  if (!locatorResult) {
    return {
      success: false,
      error: `Element not found: ${action.target}`,
    };
  }

  const { locator: locatorString, strategy } = locatorResult;

  // Verify element exists and is visible
  const verification = await verifyElementExists(page, locatorString);
  if (!verification.exists) {
    return {
      success: false,
      error: `Element exists check failed: ${action.target}`,
    };
  }

  if (!verification.visible) {
    console.warn(`[ActionExecutor] ⚠️ Element not visible, attempting click anyway`);
  }

  // Wait for element to be ready
  const ready = await waitForElement(page, locatorString, 5000);
  if (!ready) {
    console.warn(`[ActionExecutor] ⚠️ Element not ready, attempting click anyway`);
  }

  // Execute click with appropriate method based on locator type
  if (locatorString.startsWith('__ELEMENT_INDEX__:')) {
    // Index-based click (original method)
    const idx = parseInt(locatorString.split(':')[1], 10);
    const tagList = 'a,button,input,select,textarea,[role="button"],[role="link"]';
    
    await page.evaluate(
      ({ tags, i }: { tags: string; i: number }) => {
        const els = Array.from(document.querySelectorAll<HTMLElement>(tags)).filter(
          (el) => el.getBoundingClientRect().width > 0
        );
        const el = els[i] as HTMLElement;
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.click();
        }
      },
      { tags: tagList, i: idx }
    );
  } else {
    // Playwright locator click
    await session.highlight(locatorString);
    await page.locator(locatorString).first().click({ timeout: 8000 });
  }

  await page.waitForTimeout(400);

  console.log(`[ActionExecutor] ✅ Click successful using ${strategy}`);
  
  return {
    success: true,
    message: `Clicked ${action.label || action.target}`,
    metadata: { target: action.target, strategy, locator: locatorString },
  };
}

async function executeType(
  action: Extract<ValidatedBrowseAction, { type: 'type' }>,
  snapshot: PageSnapshot,
  page: Page,
  session: BrowserSession
): Promise<ActionResult> {
  console.log(`[ActionExecutor] ⌨️ Typing into: ${action.target}`);

  // Find element descriptor
  const descriptor = getElementDescriptor(snapshot, action.target);
  
  // Use smart locator
  const locatorResult = await findSmartLocator(page, action.target, descriptor);
  
  if (!locatorResult) {
    return {
      success: false,
      error: `Input field not found: ${action.target}`,
    };
  }

  const { locator: locatorString, strategy } = locatorResult;

  // Verify element
  const verification = await verifyElementExists(page, locatorString);
  if (!verification.exists) {
    return {
      success: false,
      error: `Input field not found: ${action.target}`,
    };
  }

  // Wait for input to be ready
  await waitForElement(page, locatorString, 5000);

  // Check if it's a password field (additional safety)
  let isPasswordField = false;
  
  if (locatorString.startsWith('__ELEMENT_INDEX__:')) {
    const idx = parseInt(locatorString.split(':')[1], 10);
    const tagList = 'a,button,input,select,textarea,[role="button"],[role="link"]';
    
    isPasswordField = await page.evaluate(
      ({ tags, i }: { tags: string; i: number }) => {
        const els = Array.from(document.querySelectorAll<HTMLElement>(tags)).filter(
          (el) => el.getBoundingClientRect().width > 0
        );
        const el = els[i] as HTMLInputElement;
        return el?.type === 'password';
      },
      { tags: tagList, i: idx }
    );
  } else {
    isPasswordField = await page.locator(locatorString).first().getAttribute('type')
      .then(type => type === 'password')
      .catch(() => false);
  }

  if (isPasswordField) {
    return {
      success: false,
      error: 'Typing into password fields is blocked for safety',
    };
  }

  // Execute typing
  if (locatorString.startsWith('__ELEMENT_INDEX__:')) {
    // Index-based typing (enhanced)
    const idx = parseInt(locatorString.split(':')[1], 10);
    const tagList = 'a,button,input,select,textarea,[role="button"],[role="link"]';
    
    await page.evaluate(
      ({ tags, i, text }: { tags: string; i: number; text: string }) => {
        const els = Array.from(document.querySelectorAll<HTMLElement>(tags)).filter(
          (el) => el.getBoundingClientRect().width > 0
        );
        const el = els[i] as HTMLInputElement | HTMLTextAreaElement;
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
          
          // Clear existing value
          el.value = '';
          
          // Set new value
          el.value = text;
          
          // Trigger input events for React/Vue reactivity
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          
          // Also trigger keydown/keyup for better compatibility
          el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
        }
      },
      { tags: tagList, i: idx, text: action.text }
    );
  } else {
    // Playwright locator typing
    const locator = page.locator(locatorString).first();
    
    // Clear and fill
    await locator.clear();
    await locator.fill(action.text);
    
    // Trigger additional events for compatibility
    await locator.dispatchEvent('input');
    await locator.dispatchEvent('change');
  }

  console.log(`[ActionExecutor] ✅ Type successful: "${action.text}" using ${strategy}`);
  
  return {
    success: true,
    message: `Typed "${action.text}" into ${action.target}`,
    metadata: { target: action.target, strategy, locator: locatorString, text: action.text },
  };
}

async function executePress(
  action: Extract<ValidatedBrowseAction, { type: 'press' }>,
  page: Page,
  session: BrowserSession
): Promise<ActionResult> {
  console.log(`[ActionExecutor] ⌨️ Pressing key: ${action.key}`);
  
  await session.press(action.key);
  
  return {
    success: true,
    message: `Pressed ${action.key}`,
    metadata: { key: action.key },
  };
}

async function executeScroll(
  action: Extract<ValidatedBrowseAction, { type: 'scroll' }>,
  page: Page,
  session: BrowserSession
): Promise<ActionResult> {
  console.log(`[ActionExecutor] 📜 Scrolling: ${action.direction}`);
  
  await session.scroll(action.direction);
  
  return {
    success: true,
    message: `Scrolled ${action.direction}`,
    metadata: { direction: action.direction },
  };
}

async function executeWait(
  action: Extract<ValidatedBrowseAction, { type: 'wait' }>,
  page: Page,
  session: BrowserSession
): Promise<ActionResult> {
  console.log(`[ActionExecutor] ⏳ Waiting: ${action.ms}ms`);
  
  await session.waitFor(action.ms);
  
  return {
    success: true,
    message: `Waited ${action.ms}ms`,
    metadata: { ms: action.ms },
  };
}

async function executeYouTubeControl(
  action: Extract<ValidatedBrowseAction, { type: 'youtube_control' }>,
  page: Page
): Promise<ActionResult> {
  console.log(`[ActionExecutor] 🎬 YouTube control: ${action.control}`);

  // Map controls to keyboard shortcuts
  const keyMap: Record<string, string> = {
    play: 'K',
    pause: 'K',
    mute: 'M',
    unmute: 'M',
    fullscreen: 'F',
    exit_fullscreen: 'Escape',
    seek_forward: 'L',
    seek_backward: 'J',
  };

  const key = keyMap[action.control];
  if (!key) {
    return {
      success: false,
      error: `Unknown YouTube control: ${action.control}`,
    };
  }

  await page.keyboard.press(key);
  await page.waitForTimeout(500);

  return {
    success: true,
    message: `YouTube: ${action.control}`,
    metadata: { control: action.control, key },
  };
}

async function executeSearchWeb(
  action: Extract<ValidatedBrowseAction, { type: 'search_web' }>,
  page: Page,
  session: BrowserSession
): Promise<ActionResult> {
  const engine = action.engine || 'google';
  console.log(`[ActionExecutor] 🔍 Searching ${engine}: "${action.query}"`);

  // Build search URL
  const searchUrls: Record<string, string> = {
    google: `https://www.google.com/search?q=${encodeURIComponent(action.query)}`,
    duckduckgo: `https://duckduckgo.com/?q=${encodeURIComponent(action.query)}`,
    bing: `https://www.bing.com/search?q=${encodeURIComponent(action.query)}`,
    wikipedia: `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(action.query)}`,
    youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(action.query)}`,
    github: `https://github.com/search?q=${encodeURIComponent(action.query)}`,
    stackoverflow: `https://stackoverflow.com/search?q=${encodeURIComponent(action.query)}`,
  };

  const searchUrl = searchUrls[engine];
  if (!searchUrl) {
    return {
      success: false,
      error: `Unknown search engine: ${engine}`,
    };
  }

  await session.goto(searchUrl);

  return {
    success: true,
    message: `Searched ${engine} for "${action.query}"`,
    metadata: { query: action.query, engine, url: searchUrl },
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Get element descriptor from snapshot by target reference
 * Target can be: "[3]", "role=button", "text=Sign in", etc.
 */
function getElementDescriptor(snapshot: PageSnapshot, target: string): string | undefined {
  // If target is numeric index like "[3]", get from interactiveElements
  const indexMatch = target.match(/^\[(\d+)\]$/);
  if (indexMatch) {
    const idx = parseInt(indexMatch[1], 10) - 1; // Convert to 0-indexed
    return snapshot.interactiveElements[idx];
  }

  // Otherwise, search by partial match in descriptor
  for (const descriptor of snapshot.interactiveElements) {
    if (descriptor.includes(target)) {
      return descriptor;
    }
  }

  return undefined;
}

/**
 * Convert action to human-readable English description
 */
export function actionToEnglish(action: ValidatedBrowseAction): string {
  switch (action.type) {
    case 'goto':
      return `Opening ${action.url}`;
    case 'click':
      return `Clicking ${action.label || action.target}`;
    case 'type':
      return `Typing "${action.text}" into ${action.target}`;
    case 'press':
      return `Pressing ${action.key}`;
    case 'scroll':
      return `Scrolling ${action.direction}`;
    case 'wait':
      return `Waiting ${action.ms}ms`;
    case 'extract':
      return 'Extracting results from page';
    case 'done':
      return `Done: ${action.reason}`;
    case 'youtube_control':
      return `YouTube: ${action.control}`;
    case 'search_web':
      return `Searching ${action.engine || 'Google'} for "${action.query}"`;
  }
}
