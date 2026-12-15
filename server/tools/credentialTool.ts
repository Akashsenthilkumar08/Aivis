/**
 * credential_manager - Live tool for storing and managing login credentials
 * 
 * Allows user to securely provide credentials for websites so agent can auto-login.
 * Credentials are encrypted and stored in .env (not in repo).
 */

import type { LiveToolDefinition } from './registry';
import { credentialManager } from '../browser/credentialManager';

export const storeCredentialTool: LiveToolDefinition = {
  name: 'store_credential',
  description:
    'Store login credentials for a website so the agent can auto-fill and login. ' +
    'Example: provide Netflix, YouTube, Amazon, Gmail credentials. ' +
    'Credentials are stored securely in .env and NOT exposed in logs or UI.',
  riskLevel: 'needs_confirmation',
  parameters: {
    site: {
      type: 'string',
      description:
        'Website name or domain (e.g., "netflix", "youtube", "netflix.com", "youtube.com"). ' +
        'Supported sites: netflix, youtube, gmail, amazon. Can add more if needed.',
      required: true,
      maxLength: 100,
    },
    email: {
      type: 'string',
      description:
        'Email address or username for login. Some sites use email, some use username. Leave blank if site only needs password.',
      required: false,
      maxLength: 254,
    },
    password: {
      type: 'string',
      description: 'Password for the account. Never shown in logs or UI after submission.',
      required: true,
      maxLength: 500,
    },
  },
  handler: async (args: Record<string, unknown>): Promise<{ success: boolean; message: string }> => {
    const site = String(args.site || '').trim().toLowerCase();
    const email = String(args.email || '').trim() || undefined;
    const password = String(args.password || '').trim();

    // Validation
    if (!site) {
      throw new Error('Site name is required.');
    }
    if (!password) {
      throw new Error('Password is required.');
    }

    // Store the credential
    credentialManager.storeCredential(site, email, password);

    return {
      success: true,
      message: `✅ Stored credentials for ${site}. The agent can now auto-login when visiting ${site}.`,
    };
  },
};

export const listCredentialsTool: LiveToolDefinition = {
  name: 'list_credentials',
  description: 'Show which websites have stored credentials (without revealing passwords).',
  riskLevel: 'safe',
  parameters: {},
  handler: async (): Promise<{ sites: Array<{ site: string; hasEmail: boolean }> }> => {
    const sites = credentialManager.listSites();
    return {
      sites: sites.map(s => ({
        site: s.site,
        hasEmail: s.hasEmail,
      })),
    };
  },
};

export const deleteCredentialTool: LiveToolDefinition = {
  name: 'delete_credential',
  description: 'Remove stored credentials for a website.',
  riskLevel: 'needs_confirmation',
  parameters: {
    site: {
      type: 'string',
      description: 'Website name to delete credentials for (e.g., "netflix", "youtube").',
      required: true,
      maxLength: 100,
    },
  },
  handler: async (args: Record<string, unknown>): Promise<{ success: boolean; message: string }> => {
    const site = String(args.site || '').trim().toLowerCase();

    if (!site) {
      throw new Error('Site name is required.');
    }

    credentialManager.deleteCredential(site);

    return {
      success: true,
      message: `✅ Deleted credentials for ${site}.`,
    };
  },
};

/**
 * Register credential management tools
 */
export function registerCredentialTools(registry: any): void {
  registry.register(storeCredentialTool);
  registry.register(listCredentialsTool);
  registry.register(deleteCredentialTool);
}
