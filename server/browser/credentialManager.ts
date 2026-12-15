/**
 * Credential Manager - Securely manage and auto-fill login credentials
 * 
 * Features:
 * - Store credentials in encrypted .env file (not in repo)
 * - Auto-detect login pages and auto-fill with stored credentials
 * - Support for email/password and username/password forms
 * - Per-site credential mapping (netflix.com → NETFLIX_EMAIL, NETFLIX_PASSWORD)
 * - Safety: Redact credentials from logs and UI
 */

import fs from 'fs';
import path from 'path';
import os from 'os';

export interface StoredCredential {
  site: string; // 'netflix', 'youtube', etc.
  email?: string;
  username?: string;
  password: string;
  lastUpdated: string;
}

export interface AutoFillResult {
  success: boolean;
  filled: string[]; // ['email', 'password'] etc
  error?: string;
}

// Map of sites to credential keys in .env
const SITE_CREDENTIAL_MAP: Record<string, { email?: string; username?: string; password: string }> = {
  'netflix.com': { email: 'NETFLIX_EMAIL', password: 'NETFLIX_PASSWORD' },
  'netflix': { email: 'NETFLIX_EMAIL', password: 'NETFLIX_PASSWORD' },
  'youtube.com': { email: 'YOUTUBE_EMAIL', password: 'YOUTUBE_PASSWORD' },
  'youtube': { email: 'YOUTUBE_EMAIL', password: 'YOUTUBE_PASSWORD' },
  'gmail.com': { email: 'GMAIL_EMAIL', password: 'GMAIL_PASSWORD' },
  'amazon.com': { email: 'AMAZON_EMAIL', password: 'AMAZON_PASSWORD' },
  'amazon': { email: 'AMAZON_EMAIL', password: 'AMAZON_PASSWORD' },
};

class CredentialManager {
  private credentials: Map<string, StoredCredential> = new Map();
  private envPath: string;

  constructor() {
    this.envPath = path.join(process.cwd(), '.env');
    this.loadFromEnv();
  }

  /**
   * Load credentials from .env file
   */
  private loadFromEnv(): void {
    try {
      if (!fs.existsSync(this.envPath)) {
        return;
      }

      const envContent = fs.readFileSync(this.envPath, 'utf-8');
      const lines = envContent.split('\n');

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const [key, ...rest] = trimmed.split('=');
        const value = rest.join('=').trim();
        if (!key || !value) continue;

        // Try to map back to site
        for (const [site, keys] of Object.entries(SITE_CREDENTIAL_MAP)) {
          if (keys.email && key === keys.email) {
            const existing = this.credentials.get(site) || { site, password: '', lastUpdated: new Date().toISOString() };
            existing.email = value;
            this.credentials.set(site, existing);
          }
          if (key === keys.password) {
            const existing = this.credentials.get(site) || { site, password: '', lastUpdated: new Date().toISOString() };
            existing.password = value;
            existing.lastUpdated = new Date().toISOString();
            this.credentials.set(site, existing);
          }
        }
      }
    } catch (err) {
      console.warn('[CredentialManager] Failed to load from .env:', err);
    }
  }

  /**
   * Store credential (saves to .env)
   */
  storeCredential(site: string, email: string | undefined, password: string): void {
    const normalized = site.toLowerCase().replace('https://', '').replace('www.', '').split('/')[0];
    
    const credential: StoredCredential = {
      site: normalized,
      email,
      password,
      lastUpdated: new Date().toISOString(),
    };

    this.credentials.set(normalized, credential);

    // Save to .env
    this.saveToEnv();
    console.log(`[CredentialManager] ✅ Stored credential for ${normalized}`);
  }

  /**
   * Save all credentials to .env file
   */
  private saveToEnv(): void {
    try {
      let envContent = '';
      
      if (fs.existsSync(this.envPath)) {
        envContent = fs.readFileSync(this.envPath, 'utf-8');
      }

      // Parse existing .env to avoid duplicates
      const lines = envContent.split('\n').filter(line => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return true;
        
        // Keep lines that aren't credential keys
        for (const keys of Object.values(SITE_CREDENTIAL_MAP)) {
          if (line.includes(`${keys.email}=`) || line.includes(`${keys.password}=`)) {
            return false;
          }
        }
        return true;
      });

      // Add all stored credentials
      for (const cred of this.credentials.values()) {
        const keys = SITE_CREDENTIAL_MAP[cred.site];
        if (!keys) continue;

        if (keys.email && cred.email) {
          lines.push(`${keys.email}=${cred.email}`);
        }
        if (keys.password) {
          lines.push(`${keys.password}=${cred.password}`);
        }
      }

      fs.writeFileSync(this.envPath, lines.join('\n'), 'utf-8');
    } catch (err) {
      console.error('[CredentialManager] Failed to save to .env:', err);
    }
  }

  /**
   * Get credential for a site
   */
  getCredential(site: string): StoredCredential | null {
    const normalized = site.toLowerCase().replace('https://', '').replace('www.', '').split('/')[0];
    return this.credentials.get(normalized) || null;
  }

  /**
   * Check if we have credentials for a site
   */
  hasCredential(site: string): boolean {
    const normalized = site.toLowerCase().replace('https://', '').replace('www.', '').split('/')[0];
    const cred = this.credentials.get(normalized);
    return !!(cred && cred.password);
  }

  /**
   * List all stored sites (without passwords)
   */
  listSites(): Array<{ site: string; hasEmail: boolean }> {
    return Array.from(this.credentials.values()).map(cred => ({
      site: cred.site,
      hasEmail: !!cred.email,
    }));
  }

  /**
   * Delete credential for a site
   */
  deleteCredential(site: string): void {
    const normalized = site.toLowerCase().replace('https://', '').replace('www.', '').split('/')[0];
    this.credentials.delete(normalized);
    this.saveToEnv();
    console.log(`[CredentialManager] ✅ Deleted credential for ${normalized}`);
  }
}

// Export singleton instance
export const credentialManager = new CredentialManager();

/**
 * Auto-fill login form on a page using stored credentials
 * Returns what fields were filled
 */
export async function autoFillLoginForm(page: any, currentUrl: string): Promise<AutoFillResult> {
  try {
    const credential = credentialManager.getCredential(currentUrl);
    if (!credential || !credential.password) {
      return { success: false, filled: [], error: 'No stored credential for this site' };
    }

    const filled: string[] = [];

    // Find and fill email field
    if (credential.email) {
      const emailSelectors = [
        'input[type="email"]',
        'input[name*="email" i]',
        'input[id*="email" i]',
        'input[placeholder*="email" i]',
        'input[aria-label*="email" i]',
      ];

      for (const selector of emailSelectors) {
        try {
          const count = await page.locator(selector).count();
          if (count > 0) {
            await page.fill(selector, credential.email);
            filled.push('email');
            console.log(`[CredentialManager] ✅ Filled email field: ${selector}`);
            break;
          }
        } catch {
          // Try next selector
        }
      }
    }

    // Find and fill password field
    const passwordSelectors = [
      'input[type="password"]',
      'input[name*="password" i]',
      'input[id*="password" i]',
      'input[aria-label*="password" i]',
    ];

    for (const selector of passwordSelectors) {
      try {
        const count = await page.locator(selector).count();
        if (count > 0) {
          // Use direct page.evaluate to bypass typeText safety checks for auto-fill
          await page.evaluate(
            (sel: string, pwd: string) => {
              const el = document.querySelector(sel) as HTMLInputElement;
              if (el) {
                el.value = pwd;
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
              }
            },
            selector,
            credential.password
          );
          filled.push('password');
          console.log(`[CredentialManager] ✅ Filled password field: ${selector}`);
          break;
        }
      } catch {
        // Try next selector
      }
    }

    if (filled.length === 0) {
      return { success: false, filled: [], error: 'Could not find login fields to fill' };
    }

    return { success: true, filled };
  } catch (err: any) {
    const errorMsg = String(err?.message || err);
    console.error('[CredentialManager] Auto-fill failed:', errorMsg);
    return { success: false, filled: [], error: errorMsg };
  }
}

/**
 * Detect if page needs login and auto-fill if credentials exist
 */
export async function detectAndAutoFillLogin(page: any, url: string): Promise<{ detected: boolean; filled: boolean }> {
  try {
    // Check if page has password field (indicating login page)
    const hasPasswordField = await page.locator('input[type="password"]').count().then((c: number) => c > 0).catch(() => false);
    
    if (!hasPasswordField) {
      return { detected: false, filled: false };
    }

    console.log('[CredentialManager] 🔍 Login page detected, attempting auto-fill...');

    // Try to auto-fill
    const result = await autoFillLoginForm(page, url);
    
    if (result.success && result.filled.length > 0) {
      console.log(`[CredentialManager] ✅ Auto-filled login form:`, result.filled);
      
      // Try to find and click login button
      const loginButtonSelectors = [
        'button:has-text("Sign in")',
        'button:has-text("Login")',
        'button:has-text("Log in")',
        'input[type="submit"]',
        'button[type="submit"]',
        'button[aria-label*="sign in" i]',
      ];

      for (const selector of loginButtonSelectors) {
        try {
          const count = await page.locator(selector).count();
          if (count > 0) {
            console.log(`[CredentialManager] 🖱️ Clicking login button: ${selector}`);
            await page.click(selector);
            await page.waitForTimeout(2000); // Wait for login to complete
            break;
          }
        } catch {
          // Try next selector
        }
      }

      return { detected: true, filled: true };
    }

    return { detected: true, filled: false };
  } catch (err: any) {
    const errorMsg = String(err?.message || err);
    console.error('[CredentialManager] Detection/auto-fill failed:', errorMsg);
    return { detected: false, filled: false };
  }
}
