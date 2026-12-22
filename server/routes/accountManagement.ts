import { Router, type Response } from 'express';
import crypto from 'crypto';
import { db } from '../db';
import { requireIsolatedAuth, type IsolatedRequest } from '../middleware/supabaseAuth';
import { redactSensitiveData } from '../browser/securityRedactor';

const router = Router();
router.use(requireIsolatedAuth);

const SPECIALIST_CAPABILITIES = [
  { id: 'identity', name: 'Account & Identity Agent', scope: 'Connections, auth status, permissions, revocation' },
  { id: 'session', name: 'Secure Session Agent', scope: 'Chrome/Edge isolated profiles, expiration checks, reconnection' },
  { id: 'integration', name: 'Integration Agent', scope: 'Official OAuth 2.0 APIs, service health checks' },
  { id: 'workflow', name: 'Workflow Automation Agent', scope: 'Cross-app multi-step execution & dependencies' },
  { id: 'notification', name: 'Notification Agent', scope: 'Completion, failure, approval & schedule alerts' },
  { id: 'recovery', name: 'Recovery Agent', scope: 'Checkpoints, retries, cancellation & interrupted resume' },
  { id: 'preference', name: 'Learning & Preference Agent', scope: 'User-approved preferences & reusable workflows' },
  { id: 'verification', name: 'Verification Agent', scope: 'Honest file, app & API completion verification' },
];

const OAUTH_PROVIDER_DEFS = [
  {
    provider: 'google',
    displayName: 'Google (Gmail / Drive)',
    clientIdEnv: 'GOOGLE_OAUTH_CLIENT_ID',
    clientSecretEnv: 'GOOGLE_OAUTH_CLIENT_SECRET',
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    defaultScopes: ['openid', 'email', 'profile'],
  },
  {
    provider: 'microsoft',
    displayName: 'Microsoft 365 (Outlook / Excel)',
    clientIdEnv: 'MICROSOFT_OAUTH_CLIENT_ID',
    clientSecretEnv: 'MICROSOFT_OAUTH_CLIENT_SECRET',
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    defaultScopes: ['openid', 'email', 'profile', 'offline_access'],
  },
  {
    provider: 'github',
    displayName: 'GitHub',
    clientIdEnv: 'GITHUB_OAUTH_CLIENT_ID',
    clientSecretEnv: 'GITHUB_OAUTH_CLIENT_SECRET',
    authUrl: 'https://github.com/login/oauth/authorize',
    defaultScopes: ['read:user', 'user:email'],
  },
];

function logAudit(userId: string, action: string, service: string, status: string, detail: string) {
  const safeDetail = redactSensitiveData(detail).redacted;
  db.prepare(
    'INSERT INTO security_audit_logs (id, user_id, action, service, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), userId, action, service, status, safeDetail, new Date().toISOString());
}

// GET /api/accounts — user's connected accounts + real OAuth provider configuration status
router.get('/', (req: IsolatedRequest, res: Response) => {
  const accounts = db
    .prepare(
      'SELECT id, user_id, provider, account_identifier, scopes_json, status, agent_enabled, connected_at, last_verified_at FROM connected_accounts WHERE user_id = ? ORDER BY connected_at DESC'
    )
    .all(req.userId)
    .map((row: any) => ({
      id: row.id,
      provider: row.provider,
      accountIdentifier: row.account_identifier,
      scopes: JSON.parse(row.scopes_json || '[]'),
      status: row.status,
      agentEnabled: Boolean(row.agent_enabled),
      connectedAt: row.connected_at,
      lastVerifiedAt: row.last_verified_at,
    }));

  const providers = OAUTH_PROVIDER_DEFS.map((p) => ({
    provider: p.provider,
    displayName: p.displayName,
    configured: Boolean(process.env[p.clientIdEnv]?.trim()),
    defaultScopes: p.defaultScopes,
    requiredEnv: [p.clientIdEnv, p.clientSecretEnv],
  }));

  return res.json({ accounts, providers });
});

// POST /api/accounts/connect/:provider — real OAuth 2.0 + PKCE start (never fakes connections)
router.post('/connect/:provider', (req: IsolatedRequest, res: Response) => {
  const providerKey = String(req.params.provider || '').toLowerCase().trim();
  const def = OAUTH_PROVIDER_DEFS.find((p) => p.provider === providerKey);
  if (!def) {
    return res.status(400).json({ error: `Unsupported OAuth provider: ${providerKey}` });
  }

  const clientId = process.env[def.clientIdEnv]?.trim();
  if (!clientId) {
    logAudit(
      req.userId!,
      'oauth.connect_unavailable',
      providerKey,
      'unconfigured',
      `${def.displayName} OAuth requires ${def.clientIdEnv} and ${def.clientSecretEnv}.`
    );
    return res.status(400).json({
      error: `${def.displayName} OAuth is not configured on this server. Set ${def.clientIdEnv} and ${def.clientSecretEnv} in environment variables.`,
      requiredEnv: [def.clientIdEnv, def.clientSecretEnv],
    });
  }

  const redirectUri =
    typeof req.body?.redirectUri === 'string' && req.body.redirectUri.trim()
      ? req.body.redirectUri.trim()
      : `${req.protocol}://${req.get('host')}/api/accounts/callback/${providerKey}`;

  const state = crypto.randomBytes(24).toString('base64url');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: def.defaultScopes.join(' '),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  if (providerKey === 'google') {
    params.set('access_type', 'offline');
    params.set('prompt', 'consent');
  }

  logAudit(req.userId!, 'oauth.authorization_started', providerKey, 'ok', 'Initiated PKCE S256 OAuth flow.');
  return res.json({
    provider: providerKey,
    state,
    authorizationUrl: `${def.authUrl}?${params.toString()}`,
    scopes: def.defaultScopes,
  });
});

// PATCH /api/accounts/:id/agent-access — enable/disable agent permission on an owned account
router.patch('/:id/agent-access', (req: IsolatedRequest, res: Response) => {
  const enabled = Boolean(req.body?.enabled);
  const result = db
    .prepare('UPDATE connected_accounts SET agent_enabled = ? WHERE id = ? AND user_id = ?')
    .run(enabled ? 1 : 0, req.params.id, req.userId);
  if (result.changes === 0) {
    return res.status(403).json({ error: 'Access denied or account not found.' });
  }
  logAudit(req.userId!, 'account.agent_access_updated', req.params.id, 'ok', `Agent access set to ${enabled}.`);
  return res.json({ id: req.params.id, agentEnabled: enabled });
});

// POST /api/accounts/:id/disconnect — disconnect or revoke permissions on an owned account
router.post('/:id/disconnect', (req: IsolatedRequest, res: Response) => {
  const revoke = Boolean(req.body?.revoke);
  const nextStatus = revoke ? 'revoked' : 'disconnected';
  const result = db
    .prepare(
      revoke
        ? "UPDATE connected_accounts SET status = ?, agent_enabled = 0, scopes_json = '[]' WHERE id = ? AND user_id = ?"
        : 'UPDATE connected_accounts SET status = ?, agent_enabled = 0 WHERE id = ? AND user_id = ?'
    )
    .run(nextStatus, req.params.id, req.userId);

  if (result.changes === 0) {
    return res.status(403).json({ error: 'Access denied or account not found.' });
  }
  logAudit(req.userId!, `account.${nextStatus}`, req.params.id, 'ok', `Account ${nextStatus}.`);
  return res.json({ id: req.params.id, status: nextStatus });
});

// DELETE /api/accounts/:id
router.delete('/:id', (req: IsolatedRequest, res: Response) => {
  const result = db
    .prepare('DELETE FROM connected_accounts WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.userId);
  if (result.changes === 0) {
    return res.status(403).json({ error: 'Access denied or account not found.' });
  }
  logAudit(req.userId!, 'account.deleted', req.params.id, 'ok', 'Removed connected account record.');
  return res.json({ deleted: true, id: req.params.id });
});

// GET /api/accounts/browser-profiles
router.get('/browser-profiles', (req: IsolatedRequest, res: Response) => {
  const profiles = db
    .prepare(
      'SELECT id, label, browser, approved_domains_json, session_status, created_at FROM browser_profiles WHERE user_id = ? ORDER BY created_at DESC'
    )
    .all(req.userId)
    .map((p: any) => ({
      id: p.id,
      label: p.label,
      browser: p.browser,
      approvedDomains: JSON.parse(p.approved_domains_json || '[]'),
      sessionStatus: p.session_status,
      createdAt: p.created_at,
    }));
  return res.json({ profiles });
});

// POST /api/accounts/browser-profiles
router.post('/browser-profiles', (req: IsolatedRequest, res: Response) => {
  const label = typeof req.body?.label === 'string' ? req.body.label.trim().slice(0, 80) : '';
  const browser = String(req.body?.browser || 'chrome').toLowerCase().trim();
  const rawDomains = Array.isArray(req.body?.approvedDomains) ? req.body.approvedDomains : [];
  const approvedDomains = rawDomains
    .map((d: any) => String(d || '').trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 20);

  if (!label) return res.status(400).json({ error: 'Profile label is required.' });
  if (browser !== 'chrome' && browser !== 'edge') {
    return res.status(400).json({ error: "Browser must be 'chrome' or 'edge'." });
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO browser_profiles (id, user_id, label, browser, approved_domains_json, session_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, req.userId, label, browser, JSON.stringify(approvedDomains), 'unverified', createdAt);

  logAudit(req.userId!, 'browser_profile.registered', browser, 'ok', `Registered isolated profile "${label}".`);
  return res.status(201).json({
    profile: { id, label, browser, approvedDomains, sessionStatus: 'unverified', createdAt },
  });
});

// DELETE /api/accounts/browser-profiles/:id
router.delete('/browser-profiles/:id', (req: IsolatedRequest, res: Response) => {
  const result = db
    .prepare('DELETE FROM browser_profiles WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.userId);
  if (result.changes === 0) {
    return res.status(403).json({ error: 'Access denied or profile not found.' });
  }
  logAudit(req.userId!, 'browser_profile.deleted', req.params.id, 'ok', 'Removed isolated browser profile.');
  return res.json({ deleted: true, id: req.params.id });
});

// GET /api/accounts/specialists — 8 new specialist capabilities
router.get('/specialists', (_req: IsolatedRequest, res: Response) => {
  return res.json({ specialists: SPECIALIST_CAPABILITIES });
});

// GET /api/accounts/audit-logs — secret-free security audit logs for req.userId
router.get('/audit-logs', (req: IsolatedRequest, res: Response) => {
  const logs = db
    .prepare(
      'SELECT id, action, service, status, detail, created_at FROM security_audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100'
    )
    .all(req.userId);
  return res.json({ logs });
});

// GET /api/accounts/activity — tasks + approval requests for Agent Activity view
router.get('/activity', (req: IsolatedRequest, res: Response) => {
  const tasks = db
    .prepare(
      'SELECT id, title, service, dry_run, status, steps_json, created_at, updated_at FROM agent_tasks WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50'
    )
    .all(req.userId)
    .map((t: any) => ({
      id: t.id,
      title: t.title,
      service: t.service,
      dryRun: Boolean(t.dry_run),
      status: t.status,
      steps: JSON.parse(t.steps_json || '[]'),
      createdAt: t.created_at,
      updatedAt: t.updated_at,
    }));

  const approvals = db
    .prepare(
      'SELECT id, action_type, service, description, status, created_at, decided_at FROM agent_approvals WHERE user_id = ? ORDER BY created_at DESC LIMIT 50'
    )
    .all(req.userId);

  return res.json({ tasks, approvals });
});

// POST /api/accounts/approvals/:id/decision — explicit user approve/deny for sensitive actions
router.post('/approvals/:id/decision', (req: IsolatedRequest, res: Response) => {
  const decision = req.body?.decision === 'approved' ? 'approved' : req.body?.decision === 'denied' ? 'denied' : null;
  if (!decision) return res.status(400).json({ error: "decision must be 'approved' or 'denied'." });

  const now = new Date().toISOString();
  const result = db
    .prepare('UPDATE agent_approvals SET status = ?, decided_at = ? WHERE id = ? AND user_id = ?')
    .run(decision, now, req.params.id, req.userId);
  if (result.changes === 0) {
    return res.status(403).json({ error: 'Access denied or approval request not found.' });
  }
  logAudit(req.userId!, `approval.${decision}`, req.params.id, 'ok', `User ${decision} sensitive action.`);
  return res.json({ id: req.params.id, status: decision, decidedAt: now });
});

export default router;
