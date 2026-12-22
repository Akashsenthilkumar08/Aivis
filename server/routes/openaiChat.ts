import { Router, type Response } from 'express';
import crypto from 'crypto';
import OpenAI from 'openai';
import { db, type DbMessage } from '../db';
import { requireIsolatedAuth, type IsolatedRequest } from '../middleware/supabaseAuth';

const router = Router();
router.use(requireIsolatedAuth);

const MAX_CONTEXT_MESSAGES = 24;

function getOllamaBaseUrl(): string {
  return (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/+$/, '');
}

function getPreferredOllamaModel(requested?: string): string {
  if (requested && !requested.startsWith('gpt-') && !requested.startsWith('o1') && !requested.startsWith('o3')) {
    return requested;
  }
  return process.env.OLLAMA_MODEL?.trim() || 'llama3.2:latest';
}

function isOfflineOrNetworkError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || err?.cause?.code || '').toUpperCase();
  const name = String(err.name || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    name === 'APIConnectionError' ||
    name === 'APIConnectionTimeoutError' ||
    code === 'ENOTFOUND' ||
    code === 'EAI_AGAIN' ||
    code === 'ECONNRESET' ||
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    code === 'ENETUNREACH' ||
    msg.includes('fetch failed') ||
    msg.includes('network') ||
    msg.includes('connection error') ||
    msg.includes('getaddrinfo')
  );
}

async function resolveAvailableOllamaModel(preferred: string): Promise<string | null> {
  const baseUrl = getOllamaBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const names: string[] = Array.isArray(data?.models)
      ? data.models.map((m: any) => String(m?.name || '').trim()).filter(Boolean)
      : [];
    if (names.length === 0) return null;
    if (names.includes(preferred)) return preferred;
    const llamaLatest = names.find((n) => n.toLowerCase() === 'llama3.2:latest');
    if (llamaLatest) return llamaLatest;
    const anyLlama = names.find((n) => n.toLowerCase().includes('llama'));
    if (anyLlama) return anyLlama;
    return names[0];
  } catch {
    return null;
  }
}

async function callOllamaLocal(
  model: string,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
): Promise<{ reply: string; model: string }> {
  const baseUrl = getOllamaBaseUrl();
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      keep_alive: '30m',
      options: {
        num_ctx: 4096,
        temperature: 0.6,
      },
    }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Ollama error (${res.status}): ${txt || res.statusText}`);
  }
  const data: any = await res.json();
  const reply = typeof data?.message?.content === 'string' ? data.message.content.trim() : '';
  return {
    reply: reply || 'I received an empty response from the local Llama model.',
    model: data?.model || model,
  };
}

function getOpenAIClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

/**
 * POST /api/ai/chat
 * Body: { conversationId: string, message: string, model?: string, provider?: 'openai' | 'ollama' }
 *
 * Security & offline guarantees:
 * - Protected by requireIsolatedAuth (verified Bearer JWT).
 * - Verifies the conversation belongs to req.userId before reading context or writing replies.
 * - Never exposes OPENAI_API_KEY to the browser.
 * - Automatically falls back to local offline Ollama (Llama) when OPENAI_API_KEY is unset
 *   or when the server has no internet connection.
 */
router.post('/chat', async (req: IsolatedRequest, res: Response) => {
  try {
    const conversationId =
      typeof req.body?.conversationId === 'string' ? req.body.conversationId.trim() : '';
    const userMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const requestedProvider = typeof req.body?.provider === 'string' ? req.body.provider.trim().toLowerCase() : '';
    const requestedModel = typeof req.body?.model === 'string' ? req.body.model.trim() : '';
    const model = requestedModel || process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini';

    if (!conversationId) {
      return res.status(400).json({ error: 'conversationId is required.' });
    }
    if (!userMessage) {
      return res.status(400).json({ error: 'Message content cannot be empty.' });
    }

    // 1. Verify ownership & load conversation context
    let contextMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    let currentTitle = 'New Chat';

    if (req.authMode === 'supabase' && req.supabase) {
      const { data: conv, error: convErr } = await req.supabase
        .from('conversations')
        .select('id, title')
        .eq('id', conversationId)
        .eq('user_id', req.userId!)
        .maybeSingle();

      if (convErr) return res.status(500).json({ error: convErr.message });
      if (!conv) return res.status(403).json({ error: 'Access denied or conversation not found.' });
      currentTitle = conv.title;

      const { data: history, error: histErr } = await req.supabase
        .from('messages')
        .select('role, content')
        .eq('conversation_id', conversationId)
        .eq('user_id', req.userId!)
        .order('created_at', { ascending: true })
        .limit(MAX_CONTEXT_MESSAGES);

      if (histErr) return res.status(500).json({ error: histErr.message });
      contextMessages = (history || []) as Array<{ role: 'user' | 'assistant'; content: string }>;
    } else {
      const chat = db
        .prepare('SELECT id, title FROM chats WHERE id = ? AND user_id = ?')
        .get(conversationId, req.userId) as { id: string; title: string } | undefined;

      if (!chat) {
        return res.status(403).json({ error: 'Access denied or conversation not found.' });
      }
      currentTitle = chat.title;

      const rows = db
        .prepare(
          'SELECT role, content FROM messages WHERE chat_id = ? AND user_id = ? ORDER BY created_at ASC LIMIT ?'
        )
        .all(conversationId, req.userId, MAX_CONTEXT_MESSAGES) as Array<Pick<DbMessage, 'role' | 'content'>>;
      contextMessages = rows;
    }

    const llmMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      {
        role: 'system',
        content:
          'You are a helpful, accurate, and concise AI assistant. Format responses cleanly in Markdown and use fenced code blocks with language tags for code.',
      },
      ...contextMessages.map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: userMessage },
    ];

    // 2. Try OpenAI (if configured & not explicitly requesting Ollama), else fall back to local Ollama (Llama)
    const forceOllama =
      requestedProvider === 'ollama' ||
      requestedModel.toLowerCase().includes('llama') ||
      requestedModel.toLowerCase().includes('ollama');

    let assistantReply = '';
    let usedModel = model;
    let offlineFallbackUsed = false;

    const openai = !forceOllama ? getOpenAIClient() : null;
    if (openai) {
      try {
        const completion = await openai.chat.completions.create({
          model,
          messages: llmMessages,
        });
        assistantReply =
          completion.choices?.[0]?.message?.content?.trim() ||
          'I received an empty response. Please try again.';
        usedModel = completion.model || model;
      } catch (openAiErr: any) {
        if (!isOfflineOrNetworkError(openAiErr)) {
          throw openAiErr;
        }
        console.warn('[AI Chat] OpenAI unreachable (offline/network error) — falling back to local Ollama Llama.');
        offlineFallbackUsed = true;
      }
    }

    if (!assistantReply) {
      const preferred = getPreferredOllamaModel(requestedModel);
      const localModel = await resolveAvailableOllamaModel(preferred);
      if (!localModel) {
        return res.status(503).json({
          error:
            'No internet connection or OPENAI_API_KEY configured, and local Ollama (Llama) is not reachable. Start Ollama (`ollama serve`) and ensure a model like `llama3.2:latest` or `llama3.2:1b` is pulled.',
        });
      }
      const localRes = await callOllamaLocal(localModel, llmMessages);
      assistantReply = localRes.reply;
      usedModel = localRes.model;
      offlineFallbackUsed = !forceOllama;
    }

    // 3. Persist both messages atomically under req.userId
    const nextTitle = currentTitle === 'New Chat' ? userMessage.slice(0, 60) : currentTitle;

    if (req.authMode === 'supabase' && req.supabase) {
      const { data: saved, error: saveErr } = await req.supabase
        .from('messages')
        .insert([
          {
            conversation_id: conversationId,
            user_id: req.userId!,
            role: 'user',
            content: userMessage,
          },
          {
            conversation_id: conversationId,
            user_id: req.userId!,
            role: 'assistant',
            content: assistantReply,
          },
        ])
        .select('id, conversation_id, user_id, role, content, created_at');

      if (saveErr) return res.status(500).json({ error: saveErr.message });

      await req.supabase
        .from('conversations')
        .update({ title: nextTitle, updated_at: new Date().toISOString() })
        .eq('id', conversationId)
        .eq('user_id', req.userId!);

      return res.json({
        reply: assistantReply,
        model: usedModel,
        offline: offlineFallbackUsed || forceOllama,
        messages: saved || [],
      });
    }

    const now = Date.now();
    const userMsgId = crypto.randomUUID();
    const assistantMsgId = crypto.randomUUID();
    const userTs = new Date(now).toISOString();
    const assistantTs = new Date(now + 1).toISOString();

    const tx = db.transaction(() => {
      const stmt = db.prepare(
        'INSERT INTO messages (id, chat_id, user_id, role, content, model_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      stmt.run(userMsgId, conversationId, req.userId, 'user', userMessage, null, userTs);
      stmt.run(
        assistantMsgId,
        conversationId,
        req.userId,
        'assistant',
        assistantReply,
        usedModel,
        assistantTs
      );
      db.prepare('UPDATE chats SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
        nextTitle,
        assistantTs,
        conversationId,
        req.userId
      );
    });
    tx();

    return res.json({
      reply: assistantReply,
      model: usedModel,
      offline: offlineFallbackUsed || forceOllama,
      messages: [
        {
          id: userMsgId,
          conversation_id: conversationId,
          user_id: req.userId!,
          role: 'user',
          content: userMessage,
          created_at: userTs,
        },
        {
          id: assistantMsgId,
          conversation_id: conversationId,
          user_id: req.userId!,
          role: 'assistant',
          content: assistantReply,
          created_at: assistantTs,
        },
      ],
    });
  } catch (err: any) {
    console.error('[AI Chat] Error:', err?.message || err);
    const status = typeof err?.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 500;
    return res.status(status).json({
      error: err?.message || 'Failed to generate AI response. Please try again.',
    });
  }
});

export default router;
