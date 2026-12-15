/**
 * Task Cancellation Manager - Immediate task stop/cancel
 * When user says "stop", "cancel", "stop playing", etc., immediately stop current task
 * 
 * Features:
 * - Detects stop commands in natural language
 * - Cancels running LLM generation
 * - Stops browser automation mid-action
 * - Closes media playback (YouTube, music, etc.)
 * - Cleans up resources gracefully
 */

export type CancellationReason = 'user_requested' | 'timeout' | 'error' | 'resource_limit';

export interface CancellationRequest {
  sessionId: string;
  reason: CancellationReason;
  message?: string;
  timestamp: number;
}

/**
 * Detect if user is requesting to stop/cancel
 */
export function detectCancelCommand(text: string): boolean {
  if (!text || typeof text !== 'string') return false;

  const lowerText = text.toLowerCase().trim();

  // Direct stop commands (highest priority)
  const stopPatterns = [
    /^\s*(stop|cancel|halt|abort|pause|quit|end|finish|enough|done)\s*$/,
    /^\s*stop\s+(playing|the|music|video|song|youtube|that|it|this|now)\b/,
    /^\s*(pause|stop)\s+/,
    /^\s*(don't|dont)\s+continue/,
    /^\s*(that'?s\s+)?(enough|stop|done|cancel)/,
  ];

  for (const pattern of stopPatterns) {
    if (pattern.test(lowerText)) {
      console.log('[TaskCancellation] ✅ Stop command detected:', lowerText);
      return true;
    }
  }

  // Negation patterns (user doesn't want to continue)
  const negationPatterns = [
    /^\s*no\s*(more|thanks|thanks|please)/,
    /^\s*never\s+mind/,
    /^\s*forget\s+(about\s+)?it/,
    /^\s*skip\s+(this|that)/,
  ];

  for (const pattern of negationPatterns) {
    if (pattern.test(lowerText)) {
      console.log('[TaskCancellation] ✅ Negation detected:', lowerText);
      return true;
    }
  }

  return false;
}

/**
 * Cancel a specific browser action immediately
 */
export async function cancelBrowserAction(page: any): Promise<void> {
  if (!page) return;

  try {
    console.log('[TaskCancellation] ⏹️ Cancelling browser action');

    // 1. Stop YouTube playback if on YouTube
    await cancelYouTubePlayback(page).catch(() => {});

    // 2. Close any popups/modals
    await closePageModals(page).catch(() => {});

    // 3. Stop page navigation
    await page.context().browser().contexts()[0]?.pages().forEach(async (p: any) => {
      try {
        await p.evaluate(() => window.stop());
      } catch {}
    });

    // 4. Reset to safe state
    await page.evaluate(() => {
      // Clear any timeouts/intervals that might be running
      let id = 1000;
      while (id--) {
        clearTimeout(id);
        clearInterval(id);
      }
    }).catch(() => {});

    console.log('[TaskCancellation] ✅ Browser action cancelled');
  } catch (err) {
    console.error('[TaskCancellation] Error during cancellation:', err);
  }
}

/**
 * Cancel YouTube playback specifically
 */
export async function cancelYouTubePlayback(page: any): Promise<void> {
  if (!page) return;

  const url = await page.url().catch(() => '');
  if (!url.includes('youtube.com')) return;

  console.log('[TaskCancellation] ⏹️ Stopping YouTube playback');

  try {
    // Try multiple ways to stop YouTube
    // 1. Press spacebar to pause (if not focused)
    await page.keyboard.press('Space').catch(() => {});

    // 2. Send pause command to video element
    await page.evaluate(() => {
      const video = document.querySelector('video') as HTMLVideoElement;
      if (video) {
        video.pause();
        video.currentTime = 0;
      }
    }).catch(() => {});

    // 3. Click pause button if visible
    await page
      .locator('[aria-label="Pause"]')
      .click()
      .catch(() => {});

    // 4. Use keyboard shortcut (usually 'k' on YouTube)
    await page.keyboard.press('k').catch(() => {});

    console.log('[TaskCancellation] ✅ YouTube playback stopped');
  } catch (err) {
    console.error('[TaskCancellation] Error stopping YouTube:', err);
  }
}

/**
 * Close any open modals/popups
 */
export async function closePageModals(page: any): Promise<void> {
  if (!page) return;

  try {
    // Look for close buttons
    const closeSelectors = [
      'button[aria-label="Close"]',
      'button.close',
      'button[data-dismiss="modal"]',
      '[role="dialog"] button[aria-label="Close"]',
      '.modal-close',
      '.popup-close',
      '.dialog-close',
    ];

    for (const selector of closeSelectors) {
      try {
        await page.click(selector).catch(() => {});
      } catch {}
    }

    // Press Escape key
    await page.keyboard.press('Escape').catch(() => {});

    console.log('[TaskCancellation] ✅ Closed modals');
  } catch (err) {
    console.debug('[TaskCancellation] No modals to close');
  }
}

/**
 * Manage active cancellation tokens (AbortController pattern)
 */
class CancellationTokenManager {
  private tokens: Map<string, AbortController> = new Map();

  /**
   * Create a new cancellation token for a session
   */
  createToken(sessionId: string): AbortSignal {
    const controller = new AbortController();
    this.tokens.set(sessionId, controller);
    console.log('[TaskCancellation] 🔑 Created token for session:', sessionId);
    return controller.signal;
  }

  /**
   * Cancel a session's current task
   */
  cancel(sessionId: string, reason = 'user_requested'): void {
    const controller = this.tokens.get(sessionId);
    if (!controller) {
      console.warn('[TaskCancellation] No token found for session:', sessionId);
      return;
    }

    console.log(`[TaskCancellation] ⏹️ Cancelling session ${sessionId}: ${reason}`);
    controller.abort(reason);
    this.tokens.delete(sessionId);
  }

  /**
   * Check if a session's task is cancelled
   */
  isCancelled(signal: AbortSignal): boolean {
    return signal.aborted;
  }

  /**
   * Check abort reason
   */
  getReason(signal: AbortSignal): string | null {
    return signal.reason || null;
  }

  /**
   * Clean up token
   */
  cleanup(sessionId: string): void {
    this.tokens.delete(sessionId);
  }

  /**
   * Get all active tokens
   */
  getAllTokens(): Map<string, AbortController> {
    return new Map(this.tokens);
  }
}

export const cancellationTokenManager = new CancellationTokenManager();

/**
 * Create a cancellation token for a session
 */
export function createCancellationToken(sessionId: string): AbortSignal {
  return cancellationTokenManager.createToken(sessionId);
}

/**
 * Cancel a session's task
 */
export function cancelTask(sessionId: string, reason: CancellationReason = 'user_requested'): void {
  cancellationTokenManager.cancel(sessionId, reason);
}

/**
 * Check if task is cancelled
 */
export function isTaskCancelled(signal: AbortSignal): boolean {
  return cancellationTokenManager.isCancelled(signal);
}

/**
 * Wait until cancellation is requested (for user interrupts)
 */
export function waitForCancellation(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }

    signal.addEventListener('abort', () => resolve(), { once: true });
  });
}
