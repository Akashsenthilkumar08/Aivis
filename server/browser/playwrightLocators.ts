/**
 * Smart Playwright locator strategies with fallback chain
 * Fixes element detection failures using modern Playwright locators
 * Phase 7: Playwright Smart Locators
 */

import type { Page } from 'playwright';

export interface LocatorStrategy {
  name: string;
  priority: number;
  detect: (page: Page, target: string, context?: ElementContext) => Promise<string | null>;
}

export interface ElementContext {
  role?: string;
  label?: string;
  placeholder?: string;
  text?: string;
  href?: string;
  type?: string;
}

// ═══════════════════════════════════════════════════════════════════════════
// ELEMENT CONTEXT EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Extract context from element descriptor string
 * Example: "[3] <button> Sign in" -> { role: "button", text: "Sign in" }
 */
export function parseElementContext(descriptor: string): ElementContext {
  const context: ElementContext = {};

  // Extract role from <tag> or [role="..."]
  const roleMatch = descriptor.match(/<([a-z]+)>|role="([^"]+)"/i);
  if (roleMatch) {
    context.role = roleMatch[1] || roleMatch[2];
  }

  // Extract href
  const hrefMatch = descriptor.match(/href="([^"]+)"/);
  if (hrefMatch) {
    context.href = hrefMatch[1];
  }

  // Extract placeholder
  const placeholderMatch = descriptor.match(/placeholder="([^"]+)"/i);
  if (placeholderMatch) {
    context.placeholder = placeholderMatch[1];
  }

  // Extract aria-label
  const labelMatch = descriptor.match(/aria-label="([^"]+)"/i);
  if (labelMatch) {
    context.label = labelMatch[1];
  }

  // Extract type for inputs
  const typeMatch = descriptor.match(/type="([^"]+)"/);
  if (typeMatch) {
    context.type = typeMatch[1];
  }

  // Extract visible text (after all attributes)
  const textMatch = descriptor.match(/>\s*([^<\[]+?)$/);
  if (textMatch) {
    context.text = textMatch[1].trim();
  }

  return context;
}

// ═══════════════════════════════════════════════════════════════════════════
// LOCATOR STRATEGIES (Priority Order)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Strategy 1: getByRole - Most robust, accessibility-focused
 */
export const roleLocatorStrategy: LocatorStrategy = {
  name: 'getByRole',
  priority: 1,
  async detect(page: Page, target: string, context?: ElementContext) {
    if (!context?.role) return null;

    try {
      const roleMap: Record<string, string> = {
        a: 'link',
        button: 'button',
        input: 'textbox',
        textarea: 'textbox',
        select: 'combobox',
        checkbox: 'checkbox',
        radio: 'radio',
        link: 'link',
      };

      const role = roleMap[context.role.toLowerCase()] || context.role;

      // Try with name (aria-label or text content)
      if (context.label) {
        const locator = page.getByRole(role as any, { name: new RegExp(context.label, 'i') });
        const count = await locator.count();
        if (count > 0) {
          console.log(`[Locator] ✅ Found by role="${role}" name="${context.label}"`);
          return `role=${role}[name="${context.label}"]`;
        }
      }

      if (context.text && context.text !== '(unlabeled)') {
        const locator = page.getByRole(role as any, { name: new RegExp(context.text, 'i') });
        const count = await locator.count();
        if (count > 0) {
          console.log(`[Locator] ✅ Found by role="${role}" name="${context.text}"`);
          return `role=${role}[name="${context.text}"]`;
        }
      }

      // Try role only (less specific, may match multiple)
      const locator = page.getByRole(role as any);
      const count = await locator.count();
      if (count > 0 && count < 10) { // Avoid overly broad matches
        console.log(`[Locator] ✅ Found by role="${role}" (${count} matches)`);
        return `role=${role}`;
      }
    } catch (err) {
      console.debug(`[Locator] Role strategy failed:`, err);
    }

    return null;
  },
};

/**
 * Strategy 2: getByLabel - For form inputs with labels
 */
export const labelLocatorStrategy: LocatorStrategy = {
  name: 'getByLabel',
  priority: 2,
  async detect(page: Page, target: string, context?: ElementContext) {
    if (!context?.label && !context?.text) return null;

    try {
      const labelText = context.label || context.text;
      if (!labelText || labelText === '(unlabeled)') return null;

      const locator = page.getByLabel(new RegExp(labelText, 'i'));
      const count = await locator.count();
      
      if (count > 0) {
        console.log(`[Locator] ✅ Found by label="${labelText}"`);
        return `label="${labelText}"`;
      }
    } catch (err) {
      console.debug(`[Locator] Label strategy failed:`, err);
    }

    return null;
  },
};

/**
 * Strategy 3: getByPlaceholder - For inputs with placeholder text
 */
export const placeholderLocatorStrategy: LocatorStrategy = {
  name: 'getByPlaceholder',
  priority: 3,
  async detect(page: Page, target: string, context?: ElementContext) {
    if (!context?.placeholder) return null;

    try {
      const locator = page.getByPlaceholder(new RegExp(context.placeholder, 'i'));
      const count = await locator.count();
      
      if (count > 0) {
        console.log(`[Locator] ✅ Found by placeholder="${context.placeholder}"`);
        return `placeholder="${context.placeholder}"`;
      }
    } catch (err) {
      console.debug(`[Locator] Placeholder strategy failed:`, err);
    }

    return null;
  },
};

/**
 * Strategy 4: getByText - For buttons/links with visible text
 */
export const textLocatorStrategy: LocatorStrategy = {
  name: 'getByText',
  priority: 4,
  async detect(page: Page, target: string, context?: ElementContext) {
    if (!context?.text || context.text === '(unlabeled)') return null;

    try {
      // Try exact match first
      let locator = page.getByText(context.text, { exact: true });
      let count = await locator.count();
      
      if (count > 0) {
        console.log(`[Locator] ✅ Found by exact text="${context.text}"`);
        return `text="${context.text}"`;
      }

      // Try partial match (regex)
      locator = page.getByText(new RegExp(context.text, 'i'));
      count = await locator.count();
      
      if (count > 0 && count < 5) { // Avoid overly broad matches
        console.log(`[Locator] ✅ Found by partial text="${context.text}" (${count} matches)`);
        return `text~="${context.text}"`;
      }
    } catch (err) {
      console.debug(`[Locator] Text strategy failed:`, err);
    }

    return null;
  },
};

/**
 * Strategy 5: CSS selector - Fallback for specific element types
 */
export const cssLocatorStrategy: LocatorStrategy = {
  name: 'cssSelector',
  priority: 5,
  async detect(page: Page, target: string, context?: ElementContext) {
    if (!context?.role) return null;

    try {
      // Build CSS selector based on role and attributes
      let selector = context.role.toLowerCase();

      // Add type attribute for inputs
      if (context.type && selector === 'input') {
        selector += `[type="${context.type}"]`;
      }

      // Add placeholder for inputs
      if (context.placeholder && (selector === 'input' || selector === 'textarea')) {
        selector += `[placeholder*="${context.placeholder}"]`;
      }

      // Check if selector matches
      const locator = page.locator(selector);
      const count = await locator.count();

      if (count > 0 && count < 20) { // Reasonable match count
        console.log(`[Locator] ✅ Found by CSS selector="${selector}" (${count} matches)`);
        return selector;
      }
    } catch (err) {
      console.debug(`[Locator] CSS strategy failed:`, err);
    }

    return null;
  },
};

/**
 * Strategy 6: Index-based fallback (original method)
 */
export const indexLocatorStrategy: LocatorStrategy = {
  name: 'indexBased',
  priority: 6,
  async detect(page: Page, target: string, context?: ElementContext) {
    // Extract index from [N] format
    const indexMatch = target.match(/^\[(\d+)\]$/);
    if (!indexMatch) return null;

    const idx = parseInt(indexMatch[1], 10) - 1; // Convert to 0-indexed

    try {
      // Use the same logic as original implementation
      const tagList = 'a,button,input,select,textarea,[role="button"],[role="link"]';
      
      const exists = await page.evaluate(
        ({ tags, i }: { tags: string; i: number }) => {
          const els = Array.from(document.querySelectorAll<HTMLElement>(tags)).filter(
            (el) => el.getBoundingClientRect().width > 0
          );
          return i >= 0 && i < els.length;
        },
        { tags: tagList, i: idx }
      );

      if (exists) {
        console.log(`[Locator] ✅ Found by element index [${idx + 1}]`);
        return `__ELEMENT_INDEX__:${idx}`;
      }
    } catch (err) {
      console.debug(`[Locator] Index strategy failed:`, err);
    }

    return null;
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// SMART LOCATOR RESOLUTION
// ═══════════════════════════════════════════════════════════════════════════

const ALL_STRATEGIES = [
  roleLocatorStrategy,
  labelLocatorStrategy,
  placeholderLocatorStrategy,
  textLocatorStrategy,
  cssLocatorStrategy,
  indexLocatorStrategy,
];

/**
 * Find element using smart locator fallback chain
 * Returns best matching locator string or null
 */
export async function findSmartLocator(
  page: Page,
  target: string,
  descriptor?: string
): Promise<{ locator: string; strategy: string } | null> {
  console.log(`[SmartLocator] Finding element for target="${target}"`);

  // Parse element context from descriptor
  const context = descriptor ? parseElementContext(descriptor) : {};
  console.debug(`[SmartLocator] Context:`, context);

  // Try strategies in priority order
  for (const strategy of ALL_STRATEGIES) {
    const locator = await strategy.detect(page, target, context);
    
    if (locator) {
      console.log(`[SmartLocator] ✅ Success using strategy: ${strategy.name}`);
      return { locator, strategy: strategy.name };
    }
  }

  console.warn(`[SmartLocator] ❌ All strategies failed for target="${target}"`);
  return null;
}

/**
 * Verify element exists before action execution
 * Returns true if element is present and visible
 */
export async function verifyElementExists(
  page: Page,
  locatorString: string
): Promise<{ exists: boolean; visible: boolean; count: number }> {
  try {
    // Handle index-based locators specially
    if (locatorString.startsWith('__ELEMENT_INDEX__:')) {
      const idx = parseInt(locatorString.split(':')[1], 10);
      const tagList = 'a,button,input,select,textarea,[role="button"],[role="link"]';
      
      const result = await page.evaluate(
        ({ tags, i }: { tags: string; i: number }) => {
          const els = Array.from(document.querySelectorAll<HTMLElement>(tags)).filter(
            (el) => el.getBoundingClientRect().width > 0
          );
          const el = els[i];
          return {
            exists: !!el,
            visible: el ? el.offsetParent !== null : false,
            count: 1,
          };
        },
        { tags: tagList, i: idx }
      );
      
      return result;
    }

    // Handle Playwright locators
    const locator = page.locator(locatorString).first();
    const count = await locator.count();
    
    if (count === 0) {
      return { exists: false, visible: false, count: 0 };
    }

    const visible = await locator.isVisible().catch(() => false);
    
    return { exists: true, visible, count };
  } catch (err) {
    console.debug('[VerifyElement] Error:', err);
    return { exists: false, visible: false, count: 0 };
  }
}

/**
 * Wait for element to be ready for interaction
 * Returns true if element becomes ready within timeout
 */
export async function waitForElement(
  page: Page,
  locatorString: string,
  timeoutMs = 5000
): Promise<boolean> {
  try {
    // Handle index-based locators
    if (locatorString.startsWith('__ELEMENT_INDEX__:')) {
      // For index-based, just verify it exists now (no dynamic waiting)
      const { exists } = await verifyElementExists(page, locatorString);
      return exists;
    }

    // Handle Playwright locators
    const locator = page.locator(locatorString).first();
    
    // Wait for element to be visible and enabled
    await locator.waitFor({ state: 'visible', timeout: timeoutMs });
    
    // For interactive elements, also wait for enabled state
    const isButton = await locator.evaluate((el) => 
      el.tagName === 'BUTTON' || el.getAttribute('role') === 'button'
    ).catch(() => false);
    
    if (isButton) {
      // Note: 'enabled' state is not available in older Playwright versions
      // Skip this check for compatibility
      // await locator.waitFor({ state: 'enabled', timeout: 1000 }).catch(() => {});
    }
    
    return true;
  } catch (err) {
    console.debug('[WaitForElement] Timeout or error:', err);
    return false;
  }
}
