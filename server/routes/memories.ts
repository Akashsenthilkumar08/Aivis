import { Router, type Response } from 'express';
import crypto from 'crypto';
import { db, type DbMemory } from '../db';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

export function getUserMemories(userId: string): DbMemory[] {
  return db
    .prepare('SELECT id, user_id, fact, created_at FROM memories WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId) as DbMemory[];
}

export function saveUserMemory(userId: string, rawFact: string): DbMemory | null {
  const fact = rawFact.trim();
  if (!fact) return null;

  const existing = db
    .prepare('SELECT id, user_id, fact, created_at FROM memories WHERE user_id = ? AND LOWER(fact) = LOWER(?)')
    .get(userId, fact) as DbMemory | undefined;
  if (existing) return existing;

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  db.prepare('INSERT INTO memories (id, user_id, fact, created_at) VALUES (?, ?, ?, ?)').run(
    id,
    userId,
    fact,
    createdAt
  );
  return { id, user_id: userId, fact, created_at: createdAt };
}

/**
 * Detects explicit "remember that..." / "remember my..." / "don't forget..." requests in user prompts.
 */
export function extractMemoryFact(prompt: string): string | null {
  if (!prompt || typeof prompt !== 'string') return null;
  const trimmed = prompt.trim();
  const match = trimmed.match(
    /^(?:please\s+)?(?:remember(?:\s+that)?|don'?t\s+forget(?:\s+that)?|keep\s+in\s+mind(?:\s+that)?)\s+(.+)$/i
  );
  if (!match || !match[1]) return null;
  const fact = match[1].trim().replace(/[.!?]+$/, '').trim();
  if (fact.length < 3 || fact.length > 500) return null;
  return fact;
}

// GET /api/memories
router.get('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const memories = getUserMemories(req.userId!);
    return res.json({ memories });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load memories.' });
  }
});

// POST /api/memories
router.post('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const fact = typeof req.body?.fact === 'string' ? req.body.fact.trim() : '';
    if (!fact) {
      return res.status(400).json({ error: 'Memory fact is required.' });
    }
    if (fact.length > 500) {
      return res.status(400).json({ error: 'Memory fact must be 500 characters or less.' });
    }

    const memory = saveUserMemory(req.userId!, fact);
    return res.status(201).json({ memory });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save memory.' });
  }
});

// DELETE /api/memories/:id
router.delete('/:id', (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = db
      .prepare('DELETE FROM memories WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.userId);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Memory not found.' });
    }
    return res.json({ deleted: true, id: req.params.id });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to delete memory.' });
  }
});

export default router;
