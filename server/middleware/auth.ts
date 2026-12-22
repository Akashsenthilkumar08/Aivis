import type { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

export interface AuthTokenPayload {
  userId: string;
  email: string;
  name: string;
}

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string;
  userName?: string;
}

let cachedFallbackSecret: string | null = null;

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret) return secret;
  if (!cachedFallbackSecret) {
    if (process.env.NODE_ENV === 'production') {
      console.warn(
        '[WARN] JWT_SECRET is not configured in production. Generating an ephemeral secret for this process — set JWT_SECRET in Render Environment so sessions survive restarts.'
      );
      cachedFallbackSecret = crypto.randomBytes(32).toString('hex');
    } else {
      cachedFallbackSecret = 'aivis-dev-jwt-secret-change-in-env';
    }
  }
  return cachedFallbackSecret;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret());
  if (!decoded || typeof decoded !== 'object' || typeof (decoded as any).userId !== 'string') {
    throw new Error('Invalid token payload');
  }
  return decoded as AuthTokenPayload;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

/**
 * Strict JWT authentication middleware.
 * Sets req.userId solely from the verified JWT — never from body, query, or URL params.
 */
export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  try {
    const payload = verifyAuthToken(token);
    req.userId = payload.userId;
    req.userEmail = payload.email;
    req.userName = payload.name;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
}

/**
 * Optional JWT middleware for routes like /api/chat/agent so user memories
 * are loaded when a valid token is present.
 */
export function optionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (token) {
    try {
      const payload = verifyAuthToken(token);
      req.userId = payload.userId;
      req.userEmail = payload.email;
      req.userName = payload.name;
    } catch {
      // Ignore invalid token on optional routes
    }
  }
  return next();
}
