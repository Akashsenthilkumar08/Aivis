import type { NextFunction, Request, Response } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createAnonSupabaseClient,
  createUserSupabaseClient,
  isSupabaseConfigured,
} from '../supabase';
import { verifyAuthToken } from './auth';

export interface IsolatedRequest extends Request {
  userId?: string;
  userEmail?: string;
  userName?: string;
  accessToken?: string;
  supabase?: SupabaseClient;
  authMode?: 'supabase' | 'local';
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

/**
 * Strict backend authentication & tenant-isolation middleware.
 *
 * - Always extracts the Bearer token from the Authorization header.
 * - Never trusts user_id / userId / email from req.body, req.query, or req.params.
 * - When Supabase is configured: verifies the JWT via Supabase Auth and attaches
 *   an RLS-scoped Supabase client bound to the caller's token.
 * - Otherwise (local SQLite mode): verifies the signed JWT via verifyAuthToken().
 */
export async function requireIsolatedAuth(
  req: IsolatedRequest,
  res: Response,
  next: NextFunction
) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  // 1. Supabase Auth mode (preferred production mode)
  if (isSupabaseConfigured()) {
    try {
      const anon = createAnonSupabaseClient();
      const { data, error } = await anon.auth.getUser(token);
      if (!error && data?.user?.id) {
        req.userId = data.user.id;
        req.userEmail = data.user.email || '';
        req.userName =
          (data.user.user_metadata?.name as string) ||
          (data.user.user_metadata?.full_name as string) ||
          (data.user.email?.split('@')[0] || 'User');
        req.accessToken = token;
        req.supabase = createUserSupabaseClient(token);
        req.authMode = 'supabase';
        return next();
      }
    } catch {
      // Fall through to local JWT verification only if not a valid Supabase token
    }
  }

  // 2. Local SQLite JWT fallback (for local dev / automated offline isolation tests)
  try {
    const payload = verifyAuthToken(token);
    req.userId = payload.userId;
    req.userEmail = payload.email;
    req.userName = payload.name;
    req.accessToken = token;
    req.authMode = 'local';
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}
