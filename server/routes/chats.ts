import { Router, type Response } from 'express';
import crypto from 'crypto';
import { db, type DbChat, type DbMessage } from '../db';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth';

const router = Router();
router.use(requireAuth);

// GET /api/chats — list only the logged-in user's chats, newest first
router.get('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const chats = db
      .prepare(
        'SELECT id, user_id, title, model_id, created_at, updated_at FROM chats WHERE user_id = ? ORDER BY updated_at DESC'
      )
      .all(req.userId) as DbChat[];
    return res.json({ chats });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load chats.' });
  }
});

// POST /api/chats — create a new chat for req.userId
router.post('/', (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const title = rawTitle || 'New Chat';
    const modelId = typeof req.body?.modelId === 'string' ? req.body.modelId.trim() : null;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      'INSERT INTO chats (id, user_id, title, model_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, req.userId, title, modelId, now, now);

    const chat: DbChat = {
      id,
      user_id: req.userId!,
      title,
      model_id: modelId,
      created_at: now,
      updated_at: now,
    };
    return res.status(201).json({ chat });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to create chat.' });
  }
});

// GET /api/chats/:id — return chat + messages only if owned by req.userId (else 404)
router.get('/:id', (req: AuthenticatedRequest, res: Response) => {
  try {
    const chat = db
      .prepare(
        'SELECT id, user_id, title, model_id, created_at, updated_at FROM chats WHERE id = ? AND user_id = ?'
      )
      .get(req.params.id, req.userId) as DbChat | undefined;

    if (!chat) {
      return res.status(404).json({ error: 'Chat not found.' });
    }

    const messages = db
      .prepare(
        'SELECT id, chat_id, user_id, role, content, model_name, created_at FROM messages WHERE chat_id = ? AND user_id = ? ORDER BY created_at ASC'
      )
      .all(chat.id, req.userId) as DbMessage[];

    return res.json({ chat, messages });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load chat messages.' });
  }
});

// POST /api/chats/:id/messages — save user message and/or assistant reply
router.post('/:id/messages', (req: AuthenticatedRequest, res: Response) => {
  try {
    const chat = db
      .prepare(
        'SELECT id, user_id, title, model_id, created_at, updated_at FROM chats WHERE id = ? AND user_id = ?'
      )
      .get(req.params.id, req.userId) as DbChat | undefined;

    if (!chat) {
      return res.status(404).json({ error: 'Chat not found.' });
    }

    const body = req.body || {};
    const toInsert: Array<{ role: 'user' | 'assistant'; content: string; modelName: string | null }> = [];

    if (typeof body.userMessage === 'string' && body.userMessage.trim()) {
      toInsert.push({ role: 'user', content: body.userMessage.trim(), modelName: null });
    }
    if (typeof body.assistantMessage === 'string' && body.assistantMessage.trim()) {
      toInsert.push({
        role: 'assistant',
        content: body.assistantMessage.trim(),
        modelName: typeof body.modelName === 'string' ? body.modelName.trim() : null,
      });
    }
    if (toInsert.length === 0 && (body.role === 'user' || body.role === 'assistant') && typeof body.content === 'string') {
      toInsert.push({
        role: body.role,
        content: body.content,
        modelName: typeof body.modelName === 'string' ? body.modelName.trim() : null,
      });
    }

    if (toInsert.length === 0) {
      return res.status(400).json({ error: 'Message content is required.' });
    }

    const nowBase = Date.now();
    const inserted: DbMessage[] = [];

    const insertTx = db.transaction(() => {
      const insertStmt = db.prepare(
        'INSERT INTO messages (id, chat_id, user_id, role, content, model_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      toInsert.forEach((item, idx) => {
        const msgId = crypto.randomUUID();
        const ts = new Date(nowBase + idx).toISOString();
        insertStmt.run(msgId, chat.id, req.userId, item.role, item.content, item.modelName, ts);
        inserted.push({
          id: msgId,
          chat_id: chat.id,
          user_id: req.userId!,
          role: item.role,
          content: item.content,
          model_name: item.modelName,
          created_at: ts,
        });
      });

      const nextUpdatedAt = new Date(nowBase + toInsert.length).toISOString();
      const firstUserMsg = toInsert.find((m) => m.role === 'user')?.content;
      const nextTitle =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim()
          : chat.title === 'New Chat' && firstUserMsg
          ? firstUserMsg.slice(0, 60)
          : chat.title;

      db.prepare('UPDATE chats SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        nextTitle,
        nextUpdatedAt,
        chat.id,
        req.userId
      );
    });

    insertTx();
    return res.status(201).json({ messages: inserted });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save messages.' });
  }
});

// PATCH /api/chats/:id — rename a chat owned by req.userId
router.patch('/:id', (req: AuthenticatedRequest, res: Response) => {
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title) {
      return res.status(400).json({ error: 'Chat title is required.' });
    }

    const updatedAt = new Date().toISOString();
    const result = db
      .prepare('UPDATE chats SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .run(title, updatedAt, req.params.id, req.userId);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Chat not found.' });
    }

    const chat = db
      .prepare(
        'SELECT id, user_id, title, model_id, created_at, updated_at FROM chats WHERE id = ? AND user_id = ?'
      )
      .get(req.params.id, req.userId) as DbChat;
    return res.json({ chat });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to rename chat.' });
  }
});

// DELETE /api/chats/:id — delete a chat and cascade its messages
router.delete('/:id', (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = db
      .prepare('DELETE FROM chats WHERE id = ? AND user_id = ?')
      .run(req.params.id, req.userId);

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Chat not found.' });
    }
    return res.json({ deleted: true, id: req.params.id });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to delete chat.' });
  }
});

export default router;
