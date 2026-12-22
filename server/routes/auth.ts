import { Router, type Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { db, type DbUser } from '../db';
import { requireAuth, signAuthToken, type AuthenticatedRequest } from '../middleware/auth';

const router = Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] || 'User';
  return (
    local
      .replace(/[._-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .trim() || 'User'
  );
}

// POST /api/auth/signup
router.post('/signup', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const name = rawName || deriveNameFromEmail(email);

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(password, 10);
    const createdAt = new Date().toISOString();

    db.prepare(
      'INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
    ).run(id, email, name, passwordHash, createdAt);

    const user = { id, email, name };
    const token = signAuthToken({ userId: id, email, name });
    return res.status(201).json({ token, user });
  } catch (err: any) {
    console.error('[Auth] signup error:', err?.message || err);
    return res.status(500).json({ error: 'Failed to create account.' });
  }
});

// POST /api/auth/login
router.post('/login', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Password is required.' });
    }

    const userRow = db
      .prepare('SELECT id, email, name, password_hash, created_at FROM users WHERE email = ?')
      .get(email) as DbUser | undefined;

    if (!userRow) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const user = { id: userRow.id, email: userRow.email, name: userRow.name };
    const token = signAuthToken({ userId: userRow.id, email: userRow.email, name: userRow.name });
    return res.json({ token, user });
  } catch (err: any) {
    console.error('[Auth] login error:', err?.message || err);
    return res.status(500).json({ error: 'Failed to sign in.' });
  }
});

// POST /api/auth/social (exchanges Firebase social login for a backend JWT tied to SQLite user)
router.post('/social', async (req: AuthenticatedRequest, res: Response) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';

    if (!email || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Valid email is required for social login.' });
    }

    let userRow = db
      .prepare('SELECT id, email, name FROM users WHERE email = ?')
      .get(email) as Pick<DbUser, 'id' | 'email' | 'name'> | undefined;

    if (!userRow) {
      const id = crypto.randomUUID();
      const name = rawName || deriveNameFromEmail(email);
      const randomPass = crypto.randomBytes(32).toString('hex');
      const passwordHash = await bcrypt.hash(randomPass, 10);
      const createdAt = new Date().toISOString();

      db.prepare(
        'INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)'
      ).run(id, email, name, passwordHash, createdAt);
      userRow = { id, email, name };
    }

    const token = signAuthToken({
      userId: userRow.id,
      email: userRow.email,
      name: userRow.name,
    });
    return res.json({ token, user: userRow });
  } catch (err: any) {
    console.error('[Auth] social error:', err?.message || err);
    return res.status(500).json({ error: 'Social authentication failed.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userRow = db
    .prepare('SELECT id, email, name, created_at FROM users WHERE id = ?')
    .get(req.userId) as Omit<DbUser, 'password_hash'> | undefined;

  if (!userRow) {
    return res.status(401).json({ error: 'User account not found.' });
  }
  return res.json({ user: userRow });
});

export default router;
