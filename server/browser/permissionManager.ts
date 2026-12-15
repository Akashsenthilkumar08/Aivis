/**
 * Permission Manager - Per-site permissions with allowlist
 * Controls what actions Aivis can perform on each website
 * 
 * Permission Levels:
 * - auto-allow: searching, reading, scrolling, opening links
 * - ask-first: using logged-in account, filling forms, sending messages
 * - always-ask: payments, purchases, deletes, password/settings changes
 */

import fs from 'fs';
import path from 'path';

export type PermissionLevel = 'allowed' | 'ask-every-time' | 'blocked';

export type ActionRiskLevel = 'safe' | 'moderate' | 'dangerous';

export interface SitePermission {
  domain: string;
  permission: PermissionLevel;
  lastUpdated: number;
  allowedActions?: string[]; // Specific actions allowed
}

export interface ActionClassification {
  riskLevel: ActionRiskLevel;
  needsConfirmation: boolean;
  reason?: string;
}

// Storage file
const DATA_DIR = path.join(process.cwd(), 'data');
const PERMISSIONS_FILE = path.join(DATA_DIR, 'browser_permissions.json');

/**
 * Permission Manager Class
 */
class PermissionManager {
  private permissions: Map<string, SitePermission> = new Map();
  private initialized = false;

  /**
   * Initialize permission manager (load from disk)
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Ensure data directory exists
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    // Load existing permissions
    if (fs.existsSync(PERMISSIONS_FILE)) {
      try {
        const data = JSON.parse(fs.readFileSync(PERMISSIONS_FILE, 'utf-8'));
        for (const item of data.sites || []) {
          this.permissions.set(item.domain, item);
        }
        console.log(`[PermissionManager] Loaded ${this.permissions.size} site permissions`);
      } catch (err) {
        console.error('[PermissionManager] Failed to load permissions:', err);
      }
    }

    // Set default wildcard if not exists
    if (!this.permissions.has('*')) {
      this.permissions.set('*', {
        domain: '*',
        permission: 'ask-every-time',
        lastUpdated: Date.now(),
      });
    }

    this.initialized = true;
  }

  /**
   * Save permissions to disk
   */
  private async save(): Promise<void> {
    try {
      const data = {
        version: 1,
        lastUpdated: Date.now(),
        sites: Array.from(this.permissions.values()),
      };

      fs.writeFileSync(PERMISSIONS_FILE, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      console.error('[PermissionManager] Failed to save permissions:', err);
    }
  }

  /**
   * Get permission level for a domain
   */
  async getPermission(url: string): Promise<PermissionLevel> {
    await this.initialize();

    const domain = this.extractDomain(url);
    if (!domain) return 'ask-every-time';

    // Check exact match
    const sitePermission = this.permissions.get(domain);
    if (sitePermission) {
      return sitePermission.permission;
    }

    // Check parent domains (e.g., example.com for sub.example.com)
    const parts = domain.split('.');
    for (let i = 0; i < parts.length - 1; i++) {
      const parentDomain = parts.slice(i).join('.');
      const parentPermission = this.permissions.get(parentDomain);
      if (parentPermission) {
        return parentPermission.permission;
      }
    }

    // Check wildcard default
    const wildcardPermission = this.permissions.get('*');
    return wildcardPermission?.permission || 'ask-every-time';
  }

  /**
   * Set permission for a domain
   */
  async setPermission(url: string, permission: PermissionLevel): Promise<void> {
    await this.initialize();

    const domain = this.extractDomain(url);
    if (!domain) return;

    this.permissions.set(domain, {
      domain,
      permission,
      lastUpdated: Date.now(),
    });

    await this.save();
    console.log(`[PermissionManager] Set ${domain} → ${permission}`);
  }

  /**
   * Revoke permission for a domain
   */
  async revokePermission(domain: string): Promise<void> {
    await this.initialize();

    this.permissions.delete(domain);
    await this.save();
    console.log(`[PermissionManager] Revoked ${domain}`);
  }

  /**
   * Get all site permissions
   */
  async getAllPermissions(): Promise<SitePermission[]> {
    await this.initialize();
    return Array.from(this.permissions.values());
  }

  /**
   * Clear all permissions
   */
  async clearAll(): Promise<void> {
    await this.initialize();
    
    // Keep wildcard default
    const wildcard = this.permissions.get('*');
    this.permissions.clear();
    if (wildcard) {
      this.permissions.set('*', wildcard);
    }

    await this.save();
    console.log('[PermissionManager] Cleared all site permissions');
  }

  /**
   * Classify action by risk level
   */
  classifyAction(
    action: string,
    args: Record<string, unknown>,
    url: string
  ): ActionClassification {
    const actionType = action.toLowerCase();
    const urlLower = url.toLowerCase();

    // SAFE ACTIONS - Auto-allow
    const safeActions = [
      'goto',
      'scroll',
      'wait',
      'extract',
      'done',
      'search_web',
      'youtube_control',
    ];

    if (safeActions.includes(actionType)) {
      return {
        riskLevel: 'safe',
        needsConfirmation: false,
      };
    }

    // DANGEROUS ACTIONS - Always ask
    const dangerousKeywords = [
      'delete',
      'remove',
      'purchase',
      'buy',
      'checkout',
      'payment',
      'pay',
      'billing',
      'card',
      'confirm',
      'submit order',
      'place order',
      'confirm payment',
      'change password',
      'update password',
      'account settings',
      'delete account',
      'close account',
      'deactivate',
      'unsubscribe',
      'cancel subscription',
    ];

    // Check URL for dangerous patterns
    if (dangerousKeywords.some(kw => urlLower.includes(kw))) {
      return {
        riskLevel: 'dangerous',
        needsConfirmation: true,
        reason: 'URL suggests sensitive operation',
      };
    }

    // Check action arguments (text to type, elements to click)
    const argsStr = JSON.stringify(args).toLowerCase();
    if (dangerousKeywords.some(kw => argsStr.includes(kw))) {
      return {
        riskLevel: 'dangerous',
        needsConfirmation: true,
        reason: 'Action involves sensitive operation',
      };
    }

    // MODERATE ACTIONS - Ask if logged in
    if (actionType === 'click' || actionType === 'type' || actionType === 'press') {
      // Check if likely using a logged-in feature
      const loggedInKeywords = [
        'post',
        'comment',
        'reply',
        'send',
        'message',
        'share',
        'upload',
        'publish',
        'submit',
        'save',
        'update',
        'edit',
        'create',
      ];

      if (loggedInKeywords.some(kw => argsStr.includes(kw) || urlLower.includes(kw))) {
        return {
          riskLevel: 'moderate',
          needsConfirmation: true,
          reason: 'Action may use your logged-in account',
        };
      }

      // Forms are moderate risk
      if (actionType === 'type') {
        return {
          riskLevel: 'moderate',
          needsConfirmation: true,
          reason: 'Typing into form fields',
        };
      }

      // Regular clicks are safe
      return {
        riskLevel: 'safe',
        needsConfirmation: false,
      };
    }

    // Default: moderate risk
    return {
      riskLevel: 'moderate',
      needsConfirmation: true,
      reason: 'Unknown action type',
    };
  }

  /**
   * Check if action is allowed
   * Returns { allowed: true } or { allowed: false, needsApproval: true }
   */
  async checkAction(
    action: string,
    args: Record<string, unknown>,
    url: string
  ): Promise<{ allowed: boolean; needsApproval?: boolean; reason?: string }> {
    const classification = this.classifyAction(action, args, url);

    // Safe actions always allowed
    if (classification.riskLevel === 'safe') {
      return { allowed: true };
    }

    // Dangerous actions always need approval
    if (classification.riskLevel === 'dangerous') {
      return {
        allowed: false,
        needsApproval: true,
        reason: classification.reason || 'Sensitive operation requires approval',
      };
    }

    // Moderate actions depend on site permission
    const permission = await this.getPermission(url);

    if (permission === 'allowed') {
      return { allowed: true };
    }

    if (permission === 'blocked') {
      return {
        allowed: false,
        reason: 'Site is blocked from automation',
      };
    }

    // ask-every-time
    return {
      allowed: false,
      needsApproval: true,
      reason: classification.reason || 'Site requires permission for this action',
    };
  }

  /**
   * Extract domain from URL
   */
  private extractDomain(url: string): string | null {
    try {
      const hostname = new URL(url).hostname;
      return hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      return null;
    }
  }
}

// Export singleton instance
export const permissionManager = new PermissionManager();

/**
 * Get permission level for a URL
 */
export async function getPermission(url: string): Promise<PermissionLevel> {
  return permissionManager.getPermission(url);
}

/**
 * Set permission for a URL
 */
export async function setPermission(url: string, permission: PermissionLevel): Promise<void> {
  return permissionManager.setPermission(url, permission);
}

/**
 * Check if action is allowed
 */
export async function checkAction(
  action: string,
  args: Record<string, unknown>,
  url: string
): Promise<{ allowed: boolean; needsApproval?: boolean; reason?: string }> {
  return permissionManager.checkAction(action, args, url);
}

/**
 * Get all site permissions
 */
export async function getAllPermissions(): Promise<SitePermission[]> {
  return permissionManager.getAllPermissions();
}

/**
 * Revoke permission for a domain
 */
export async function revokePermission(domain: string): Promise<void> {
  return permissionManager.revokePermission(domain);
}

/**
 * Clear all permissions
 */
export async function clearAllPermissions(): Promise<void> {
  return permissionManager.clearAll();
}
