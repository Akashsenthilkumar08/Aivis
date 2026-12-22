import { Router, type Response } from 'express';
import crypto from 'crypto';
import { db, type DbChat, type DbMessage } from '../db';
import { requireIsolatedAuth, type IsolatedRequest } from '../middleware/supabaseAuth';

const router = Router();
router.use(requireIsolatedAuth);

interface ConversationDTO {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface MessageDTO {
  id: string;
  conversation_id: string;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}

function mapChat(row: DbChat): ConversationDTO {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapMessage(row: DbMessage): MessageDTO {
  return {
    id: row.id,
    conversation_id: row.chat_id,
    user_id: row.user_id,
    role: row.role,
    content: row.content,
    created_at: row.created_at,
  };
}

// GET /api/conversations?q=... — list ONLY authenticated user's conversations
router.get('/', async (req: IsolatedRequest, res: Response) => {
  try {
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    if (req.authMode === 'supabase' && req.supabase) {
      let query = req.supabase
        .from('conversations')
        .select('id, user_id, title, created_at, updated_at')
        .eq('user_id', req.userId!)
        .order('updated_at', { ascending: false });

      if (search) {
        query = query.ilike('title', `%${search}%`);
      }

      const { data, error } = await query;
      if (error) {
        return res.status(500).json({ error: error.message });
      }
      return res.json({ conversations: (data || []) as ConversationDTO[] });
    }

    // Local SQLite mode — ALWAYS filter by authenticated req.userId
    const rows = search
      ? (db
          .prepare(
            'SELECT id, user_id, title, model_id, created_at, updated_at FROM chats WHERE user_id = ? AND LOWER(title) LIKE ? ORDER BY updated_at DESC'
          )
          .all(req.userId, `%${search.toLowerCase()}%`) as DbChat[])
      : (db
          .prepare(
            'SELECT id, user_id, title, model_id, created_at, updated_at FROM chats WHERE user_id = ? ORDER BY updated_at DESC'
          )
          .all(req.userId) as DbChat[]);

    return res.json({ conversations: rows.map(mapChat) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load conversations.' });
  }
});

// POST /api/conversations — create a new conversation bound to req.userId
router.post('/', async (req: IsolatedRequest, res: Response) => {
  try {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const title = rawTitle.slice(0, 120) || 'New Chat';

    if (req.authMode === 'supabase' && req.supabase) {
      const { data, error } = await req.supabase
        .from('conversations')
        .insert({ user_id: req.userId!, title })
        .select('id, user_id, title, created_at, updated_at')
        .single();

      if (error) {
        return res.status(500).json({ error: error.message });
      }
      return res.status(201).json({ conversation: data as ConversationDTO });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO chats (id, user_id, title, model_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, req.userId, title, null, now, now);

    return res.status(201).json({
      conversation: {
        id,
        user_id: req.userId!,
        title,
        created_at: now,
        updated_at: now,
      } satisfies ConversationDTO,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to create conversation.' });
  }
});

// GET /api/conversations/:id — returns conversation + messages ONLY if owned by req.userId
router.get('/:id', async (req: IsolatedRequest, res: Response) => {
  try {
    const id = req.params.id;

    if (req.authMode === 'supabase' && req.supabase) {
      const { data: conv, error: convErr } = await req.supabase
        .from('conversations')
        .select('id, user_id, title, created_at, updated_at')
        .eq('id', id)
        .eq('user_id', req.userId!)
        .maybeSingle();

      if (convErr) return res.status(500).json({ error: convErr.message });
      if (!conv) return res.status(403).json({ error: 'Access denied or conversation not found.' });

      const { data: msgs, error: msgErr } = await req.supabase
        .from('messages')
        .select('id, conversation_id, user_id, role, content, created_at')
        .eq('conversation_id', id)
        .eq('user_id', req.userId!)
        .order('created_at', { ascending: true });

      if (msgErr) return res.status(500).json({ error: msgErr.message });
      return res.json({ conversation: conv as ConversationDTO, messages: (msgs || []) as MessageDTO[] });
    }

    const chat = db
      .prepare(
        'SELECT id, user_id, title, model_id, created_at, updated_at FROM chats WHERE id = ? AND user_id = ?'
      )
      .get(id, req.userId) as DbChat | undefined;

    if (!chat) {
      return res.status(403).json({ error: 'Access denied or conversation not found.' });
    }

    const rows = db
      .prepare(
        'SELECT id, chat_id, user_id, role, content, model_name, created_at FROM messages WHERE chat_id = ? AND user_id = ? ORDER BY created_at ASC'
      )
      .all(chat.id, req.userId) as DbMessage[];

    return res.json({ conversation: mapChat(chat), messages: rows.map(mapMessage) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load conversation.' });
  }
});

// PATCH /api/conversations/:id — rename conversation (owner only)
router.patch('/:id', async (req: IsolatedRequest, res: Response) => {
  try {
    const id = req.params.id;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
    if (!title) {
      return res.status(400).json({ error: 'Conversation title is required.' });
    }

    if (req.authMode === 'supabase' && req.supabase) {
      const { data, error } = await req.supabase
        .from('conversations')
        .update({ title, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', req.userId!)
        .select('id, user_id, title, created_at, updated_at')
        .maybeSingle();

      if (error) return res.status(500).json({ error: error.message });
      if (!data) return res.status(403).json({ error: 'Access denied or conversation not found.' });
      return res.json({ conversation: data as ConversationDTO });
    }

    const updatedAt = new Date().toISOString();
    const result = db
      .prepare('UPDATE chats SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?')
      .run(title, updatedAt, id, req.userId);

    if (result.changes === 0) {
      return res.status(403).json({ error: 'Access denied or conversation not found.' });
    }

    const updated = db
      .prepare(
        'SELECT id, user_id, title, model_id, created_at, updated_at FROM chats WHERE id = ? AND user_id = ?'
      )
      .get(id, req.userId) as DbChat;
    return res.json({ conversation: mapChat(updated) });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to rename conversation.' });
  }
});

// DELETE /api/conversations/:id — delete conversation and cascade messages (owner only)
router.delete('/:id', async (req: IsolatedRequest, res: Response) => {
  try {
    const id = req.params.id;

    if (req.authMode === 'supabase' && req.supabase) {
      const { data, error } = await req.supabase
        .from('conversations')
        .delete()
        .eq('id', id)
        .eq('user_id', req.userId!)
        .select('id')
        .maybeSingle();

      if (error) return res.status(500).json({ error: error.message });
      if (!data) return res.status(403).json({ error: 'Access denied or conversation not found.' });
      return res.json({ deleted: true, id });
    }

    const result = db
      .prepare('DELETE FROM chats WHERE id = ? AND user_id = ?')
      .run(id, req.userId);

    if (result.changes === 0) {
      return res.status(403).json({ error: 'Access denied or conversation not found.' });
    }
    return res.json({ deleted: true, id });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to delete conversation.' });
  }
});

// POST /api/conversations/:id/messages — save message(s) strictly owned by req.userId
router.post('/:id/messages', async (req: IsolatedRequest, res: Response) => {
  try {
    const id = req.params.id;
    const body = req.body || {};

    const toInsert: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    if (typeof body.userMessage === 'string' && body.userMessage.trim()) {
      toInsert.push({ role: 'user', content: body.userMessage.trim() });
    }
    if (typeof body.assistantMessage === 'string' && body.assistantMessage.trim()) {
      toInsert.push({ role: 'assistant', content: body.assistantMessage.trim() });
    }
    if (
      toInsert.length === 0 &&
      (body.role === 'user' || body.role === 'assistant') &&
      typeof body.content === 'string' &&
      body.content.trim()
    ) {
      toInsert.push({ role: body.role, content: body.content.trim() });
    }

    if (toInsert.length === 0) {
      return res.status(400).json({ error: 'Message content is required.' });
    }

    if (req.authMode === 'supabase' && req.supabase) {
      const { data: conv, error: convErr } = await req.supabase
        .from('conversations')
        .select('id, title')
        .eq('id', id)
        .eq('user_id', req.userId!)
        .maybeSingle();

      if (convErr) return res.status(500).json({ error: convErr.message });
      if (!conv) return res.status(403).json({ error: 'Access denied or conversation not found.' });

      const rowsToInsert = toInsert.map((m) => ({
        conversation_id: id,
        user_id: req.userId!,
        role: m.role,
        content: m.content,
      }));

      const { data: inserted, error: insertErr } = await req.supabase
        .from('messages')
        .insert(rowsToInsert)
        .select('id, conversation_id, user_id, role, content, created_at');

      if (insertErr) return res.status(500).json({ error: insertErr.message });

      const firstUserMsg = toInsert.find((m) => m.role === 'user')?.content;
      const nextTitle =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 120)
          : conv.title === 'New Chat' && firstUserMsg
          ? firstUserMsg.slice(0, 60)
          : conv.title;

      await req.supabase
        .from('conversations')
        .update({ title: nextTitle, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', req.userId!);

      return res.status(201).json({ messages: (inserted || []) as MessageDTO[] });
    }

    const chat = db
      .prepare('SELECT id, title FROM chats WHERE id = ? AND user_id = ?')
      .get(id, req.userId) as { id: string; title: string } | undefined;

    if (!chat) {
      return res.status(403).json({ error: 'Access denied or conversation not found.' });
    }

    const nowBase = Date.now();
    const inserted: MessageDTO[] = [];

    const tx = db.transaction(() => {
      const stmt = db.prepare(
        'INSERT INTO messages (id, chat_id, user_id, role, content, model_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      toInsert.forEach((item, idx) => {
        const msgId = crypto.randomUUID();
        const ts = new Date(nowBase + idx).toISOString();
        stmt.run(msgId, id, req.userId, item.role, item.content, null, ts);
        inserted.push({
          id: msgId,
          conversation_id: id,
          user_id: req.userId!,
          role: item.role,
          content: item.content,
          created_at: ts,
        });
      });

      const firstUserMsg = toInsert.find((m) => m.role === 'user')?.content;
      const nextTitle =
        typeof body.title === 'string' && body.title.trim()
          ? body.title.trim().slice(0, 120)
          : chat.title === 'New Chat' && firstUserMsg
          ? firstUserMsg.slice(0, 60)
          : chat.title;

      db.prepare('UPDATE chats SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        nextTitle,
        new Date(nowBase + toInsert.length).toISOString(),
        id,
        req.userId
      );
    });

    tx();
    return res.status(201).json({ messages: inserted });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to save messages.' });
  }
});

// DELETE /api/conversations/:id/messages — clear conversation messages (owner only)
router.delete('/:id/messages', async (req: IsolatedRequest, res: Response) => {
  try {
    const id = req.params.id;

    if (req.authMode === 'supabase' && req.supabase) {
      const { data: conv, error: convErr } = await req.supabase
        .from('conversations')
        .select('id')
        .eq('id', id)
        .eq('user_id', req.userId!)
        .maybeSingle();

      if (convErr) return res.status(500).json({ error: convErr.message });
      if (!conv) return res.status(403).json({ error: 'Access denied or conversation not found.' });

      const { error: delErr } = await req.supabase
        .from('messages')
        .delete()
        .eq('conversation_id', id)
        .eq('user_id', req.userId!);

      if (delErr) return res.status(500).json({ error: delErr.message });
      return res.json({ cleared: true, id });
    }

    const chat = db
      .prepare('SELECT id FROM chats WHERE id = ? AND user_id = ?')
      .get(id, req.userId) as { id: string } | undefined;

    if (!chat) {
      return res.status(403).json({ error: 'Access denied or conversation not found.' });
    }

    db.prepare('DELETE FROM messages WHERE chat_id = ? AND user_id = ?').run(id, req.userId);
    return res.json({ cleared: true, id });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to clear conversation.' });
  }
});

export default router;
