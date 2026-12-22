import { Router, type Response } from 'express';
import crypto from 'crypto';
import OpenAI from 'openai';
import { GoogleGenAI } from '@google/genai';
import Groq from 'groq-sdk';
import { db, type DbMessageImage } from '../db';
import { requireIsolatedAuth, type IsolatedRequest } from '../middleware/supabaseAuth';

const router = Router();
router.use(requireIsolatedAuth);

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB decoded limit
const MAX_IMAGES_PER_REQUEST = 4;
const VISION_TIMEOUT_MS = 60_000;
const STORAGE_BUCKET = 'chat-images';

interface IncomingImage {
  dataUrl: string;
  mimeType: string;
  base64: string;
  sizeBytes: number;
  filename: string;
}

function parseAndValidateImage(raw: any, index: number): IncomingImage {
  const dataUrl = typeof raw?.dataUrl === 'string' ? raw.dataUrl.trim() : '';
  const rawName = typeof raw?.name === 'string' ? raw.name.trim() : `capture_${index + 1}.jpg`;
  const filename = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || `capture_${index + 1}.jpg`;

  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error(
      `Unsupported image format for "${filename}". Please use JPEG, PNG, or WebP images.`
    );
  }

  const mimeType = match[1].toLowerCase();
  const base64 = match[2];
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(
      `Unsupported MIME type "${mimeType}". Only JPEG, PNG, and WebP are allowed.`
    );
  }

  const sizeBytes = Math.floor((base64.length * 3) / 4);
  if (sizeBytes <= 0) {
    throw new Error(`Image "${filename}" is empty.`);
  }
  if (sizeBytes > MAX_IMAGE_BYTES) {
    throw new Error(
      `Image "${filename}" exceeds the 8 MB limit (${(sizeBytes / (1024 * 1024)).toFixed(1)} MB).`
    );
  }

  return { dataUrl, mimeType, base64, sizeBytes, filename };
}

async function analyzeWithOpenAI(
  prompt: string,
  images: IncomingImage[]
): Promise<{ reply: string; model: string }> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error('OPENAI_API_KEY not configured');
  const model = process.env.OPENAI_VISION_MODEL?.trim() || 'gpt-4o-mini';
  const client = new OpenAI({ apiKey });

  const content: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [
    { type: 'text', text: prompt },
    ...images.map((img) => ({
      type: 'image_url' as const,
      image_url: { url: img.dataUrl, detail: 'auto' as const },
    })),
  ];

  const completion = await client.chat.completions.create(
    {
      model,
      messages: [
        {
          role: 'system',
          content:
            'You are Aivis, a sharp multimodal AI assistant. Analyze the provided image pixels carefully and answer the user question accurately using clean Markdown.',
        },
        { role: 'user', content },
      ],
      max_tokens: 2048,
    },
    { signal: AbortSignal.timeout(VISION_TIMEOUT_MS) }
  );

  const reply = completion.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new Error('OpenAI Vision returned an empty response.');
  return { reply, model: completion.model || model };
}

async function analyzeWithGemini(
  prompt: string,
  images: IncomingImage[]
): Promise<{ reply: string; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY not configured');
  const ai = new GoogleGenAI({ apiKey });
  const candidates = Array.from(
    new Set(
      [
        process.env.GEMINI_VISION_MODEL?.trim(),
        'gemini-3.5-flash-lite',
        'gemini-3.8-flash',
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash',
      ].filter(Boolean) as string[]
    )
  );

  let lastErr: any = null;
  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              ...images.map((img) => ({
                inlineData: { mimeType: img.mimeType, data: img.base64 },
              })),
            ],
          },
        ],
      });
      const reply = typeof response?.text === 'string' ? response.text.trim() : '';
      if (reply) return { reply, model };
    } catch (err: any) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Gemini Vision returned an empty response.');
}

async function analyzeWithGroqVision(
  prompt: string,
  images: IncomingImage[]
): Promise<{ reply: string; model: string }> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) throw new Error('GROQ_API_KEY not configured');
  const model =
    process.env.GROQ_VISION_MODEL?.trim() || 'meta-llama/llama-4-scout-17b-16e-instruct';
  const groq = new Groq({ apiKey });

  const content: any[] = [
    { type: 'text', text: prompt },
    ...images.map((img) => ({
      type: 'image_url',
      image_url: { url: img.dataUrl },
    })),
  ];

  const completion = await groq.chat.completions.create({
    model,
    messages: [
      {
        role: 'system',
        content:
          'You are Aivis, a sharp multimodal AI assistant. Analyze the provided image pixels carefully and answer the user question accurately using clean Markdown.',
      },
      { role: 'user', content },
    ],
    max_tokens: 2048,
  });

  const reply = completion.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new Error('Groq Vision returned an empty response.');
  return { reply, model };
}

/**
 * POST /api/vision/analyze
 * Body: { conversationId?: string, prompt?: string, images: [{ dataUrl, name? }] }
 *
 * - Strictly requires authentication (Bearer JWT).
 * - Validates MIME types (JPEG/PNG/WebP) and decoded byte sizes (max 8 MB each, max 4 images).
 * - Sends actual image pixels to a vision-capable model (OpenAI -> Gemini -> Groq Llama 4 Scout Vision).
 * - Saves images privately bound to (user_id, conversation_id, message_id).
 */
router.post('/analyze', async (req: IsolatedRequest, res: Response) => {
  try {
    const rawImages = Array.isArray(req.body?.images) ? req.body.images : [];
    if (rawImages.length === 0) {
      return res.status(400).json({ error: 'Please attach at least one image to analyze.' });
    }
    if (rawImages.length > MAX_IMAGES_PER_REQUEST) {
      return res.status(400).json({
        error: `You can attach up to ${MAX_IMAGES_PER_REQUEST} images per message.`,
      });
    }

    let images: IncomingImage[];
    try {
      images = rawImages.map((img: any, idx: number) => parseAndValidateImage(img, idx));
    } catch (validationErr: any) {
      return res.status(400).json({ error: validationErr?.message || 'Invalid image attachment.' });
    }

    const promptText =
      typeof req.body?.prompt === 'string' && req.body.prompt.trim()
        ? req.body.prompt.trim()
        : 'Please analyze this image and describe what you see in detail.';

    const conversationId =
      typeof req.body?.conversationId === 'string' && req.body.conversationId.trim()
        ? req.body.conversationId.trim()
        : '';

    // Verify ownership if a conversationId was provided
    if (conversationId) {
      if (req.authMode === 'supabase' && req.supabase) {
        const { data: conv, error: convErr } = await req.supabase
          .from('conversations')
          .select('id')
          .eq('id', conversationId)
          .eq('user_id', req.userId!)
          .maybeSingle();
        if (convErr) return res.status(500).json({ error: convErr.message });
        if (!conv) {
          return res.status(403).json({ error: 'Access denied or conversation not found.' });
        }
      } else {
        const chat = db
          .prepare('SELECT id FROM chats WHERE id = ? AND user_id = ?')
          .get(conversationId, req.userId);
        if (!chat) {
          return res.status(403).json({ error: 'Access denied or conversation not found.' });
        }
      }
    }

    // Try configured vision-capable providers in order (real pixel analysis only)
    const providers: Array<{ name: string; run: () => Promise<{ reply: string; model: string }> }> = [];
    if (process.env.OPENAI_API_KEY?.trim()) {
      providers.push({ name: 'OpenAI Vision', run: () => analyzeWithOpenAI(promptText, images) });
    }
    if (process.env.GEMINI_API_KEY?.trim()) {
      providers.push({ name: 'Gemini Vision', run: () => analyzeWithGemini(promptText, images) });
    }
    if (process.env.GROQ_API_KEY?.trim()) {
      providers.push({ name: 'Groq Vision', run: () => analyzeWithGroqVision(promptText, images) });
    }

    if (providers.length === 0) {
      return res.status(503).json({
        error:
          'No vision-capable AI provider is configured on the server. Set OPENAI_API_KEY, GEMINI_API_KEY, or GROQ_API_KEY.',
      });
    }

    let result: { reply: string; model: string } | null = null;
    const errors: string[] = [];

    for (const provider of providers) {
      try {
        result = await provider.run();
        break;
      } catch (err: any) {
        const msg = err?.message || String(err);
        console.warn(`[Vision] ${provider.name} failed:`, msg);
        errors.push(`${provider.name}: ${msg}`);
      }
    }

    if (!result) {
      return res.status(502).json({
        error: `AI Vision analysis failed. ${errors.join(' | ')}`,
      });
    }

    // Persist message + private images bound strictly to (user_id, conversation_id, message_id)
    const savedImages: Array<{
      id: string;
      mimeType: string;
      filename: string;
      sizeBytes: number;
      url: string;
      dataUrl: string;
    }> = [];

    if (conversationId) {
      const now = Date.now();
      const userMsgId = crypto.randomUUID();
      const assistantMsgId = crypto.randomUUID();
      const userTs = new Date(now).toISOString();
      const assistantTs = new Date(now + 1).toISOString();
      const titlePreview = promptText.slice(0, 60);

      if (req.authMode === 'supabase' && req.supabase) {
        const { error: msgErr } = await req.supabase.from('messages').insert([
          {
            id: userMsgId,
            conversation_id: conversationId,
            user_id: req.userId!,
            role: 'user',
            content: promptText,
          },
          {
            id: assistantMsgId,
            conversation_id: conversationId,
            user_id: req.userId!,
            role: 'assistant',
            content: result.reply,
          },
        ]);
        if (msgErr) console.warn('[Vision] Supabase message insert warning:', msgErr.message);

        await req.supabase
          .from('conversations')
          .update({ title: titlePreview, updated_at: assistantTs })
          .eq('id', conversationId)
          .eq('user_id', req.userId!)
          .eq('title', 'New Chat');

        for (const img of images) {
          const imgId = crypto.randomUUID();
          const ext = img.mimeType === 'image/png' ? 'png' : img.mimeType === 'image/webp' ? 'webp' : 'jpg';
          const storagePath = `${req.userId!}/${conversationId}/${userMsgId}/${imgId}.${ext}`;
          let signedUrl = img.dataUrl;

          try {
            const buffer = Buffer.from(img.base64, 'base64');
            const { error: upErr } = await req.supabase.storage
              .from(STORAGE_BUCKET)
              .upload(storagePath, buffer, { contentType: img.mimeType, upsert: false });

            if (!upErr) {
              const { data: signed } = await req.supabase.storage
                .from(STORAGE_BUCKET)
                .createSignedUrl(storagePath, 60 * 60);
              if (signed?.signedUrl) signedUrl = signed.signedUrl;
            }
          } catch (stErr: any) {
            console.warn('[Vision] Private storage upload skipped:', stErr?.message || stErr);
          }

          await req.supabase.from('message_images').insert({
            id: imgId,
            conversation_id: conversationId,
            message_id: userMsgId,
            user_id: req.userId!,
            storage_path: storagePath,
            mime_type: img.mimeType,
            filename: img.filename,
            size_bytes: img.sizeBytes,
          });

          savedImages.push({
            id: imgId,
            mimeType: img.mimeType,
            filename: img.filename,
            sizeBytes: img.sizeBytes,
            url: signedUrl,
            dataUrl: img.dataUrl,
          });
        }
      } else {
        const tx = db.transaction(() => {
          db.prepare(
            'INSERT INTO messages (id, chat_id, user_id, role, content, model_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
          ).run(userMsgId, conversationId, req.userId, 'user', promptText, null, userTs);

          db.prepare(
            'INSERT INTO messages (id, chat_id, user_id, role, content, model_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
          ).run(
            assistantMsgId,
            conversationId,
            req.userId,
            'assistant',
            result!.reply,
            result!.model,
            assistantTs
          );

          const imgStmt = db.prepare(
            'INSERT INTO message_images (id, conversation_id, message_id, user_id, mime_type, filename, size_bytes, data_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          );

          for (const img of images) {
            const imgId = crypto.randomUUID();
            imgStmt.run(
              imgId,
              conversationId,
              userMsgId,
              req.userId,
              img.mimeType,
              img.filename,
              img.sizeBytes,
              img.dataUrl,
              userTs
            );
            savedImages.push({
              id: imgId,
              mimeType: img.mimeType,
              filename: img.filename,
              sizeBytes: img.sizeBytes,
              url: `/api/vision/images/${imgId}`,
              dataUrl: img.dataUrl,
            });
          }

          db.prepare(
            "UPDATE chats SET title = CASE WHEN title = 'New Chat' THEN ? ELSE title END, updated_at = ? WHERE id = ? AND user_id = ?"
          ).run(titlePreview, assistantTs, conversationId, req.userId);
        });
        tx();
      }
    }

    return res.json({
      reply: result.reply,
      model: result.model,
      images: savedImages,
    });
  } catch (err: any) {
    console.error('[Vision] Unexpected error:', err?.message || err);
    return res.status(500).json({
      error: err?.message || 'Unexpected error while analyzing image.',
    });
  }
});

/**
 * GET /api/vision/images/:id
 * Serves a private image ONLY if owned by the authenticated caller (else 403).
 */
router.get('/images/:id', async (req: IsolatedRequest, res: Response) => {
  try {
    const id = req.params.id;
    if (req.authMode === 'supabase' && req.supabase) {
      const { data: row, error } = await req.supabase
        .from('message_images')
        .select('id, user_id, storage_path, mime_type')
        .eq('id', id)
        .eq('user_id', req.userId!)
        .maybeSingle();

      if (error) return res.status(500).json({ error: error.message });
      if (!row || !row.storage_path) return res.status(403).json({ error: 'Access denied.' });

      const { data: signed, error: signErr } = await req.supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(row.storage_path, 300);

      if (signErr || !signed?.signedUrl) {
        return res.status(404).json({ error: 'Image unavailable.' });
      }
      return res.json({ url: signed.signedUrl, mimeType: row.mime_type });
    }

    const row = db
      .prepare(
        'SELECT id, conversation_id, message_id, user_id, mime_type, filename, size_bytes, data_url, created_at FROM message_images WHERE id = ? AND user_id = ?'
      )
      .get(id, req.userId) as DbMessageImage | undefined;

    if (!row) return res.status(403).json({ error: 'Access denied or image not found.' });

    const b64 = row.data_url.split(',')[1] || '';
    const buf = Buffer.from(b64, 'base64');
    res.setHeader('Content-Type', row.mime_type);
    res.setHeader('Cache-Control', 'private, max-age=300');
    return res.send(buf);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load image.' });
  }
});

/**
 * GET /api/vision/conversations/:conversationId/images
 * Lists private images belonging ONLY to req.userId for a given conversation.
 */
router.get('/conversations/:conversationId/images', async (req: IsolatedRequest, res: Response) => {
  try {
    const conversationId = req.params.conversationId;

    if (req.authMode === 'supabase' && req.supabase) {
      const { data: rows, error } = await req.supabase
        .from('message_images')
        .select('id, message_id, storage_path, mime_type, filename, size_bytes, created_at')
        .eq('conversation_id', conversationId)
        .eq('user_id', req.userId!)
        .order('created_at', { ascending: true });

      if (error) return res.status(500).json({ error: error.message });

      const images = await Promise.all(
        (rows || []).map(async (r: any) => {
          let signedUrl = '';
          if (r.storage_path) {
            const { data } = await req.supabase!.storage
              .from(STORAGE_BUCKET)
              .createSignedUrl(r.storage_path, 3600);
            signedUrl = data?.signedUrl || '';
          }
          return {
            id: r.id,
            message_id: r.message_id,
            mime_type: r.mime_type,
            filename: r.filename,
            size_bytes: r.size_bytes,
            url: signedUrl,
            created_at: r.created_at,
          };
        })
      );
      return res.json({ images });
    }

    const rows = db
      .prepare(
        'SELECT id, message_id, mime_type, filename, size_bytes, data_url, created_at FROM message_images WHERE conversation_id = ? AND user_id = ? ORDER BY created_at ASC'
      )
      .all(conversationId, req.userId) as DbMessageImage[];

    return res.json({
      images: rows.map((r) => ({
        id: r.id,
        message_id: r.message_id,
        mime_type: r.mime_type,
        filename: r.filename,
        size_bytes: r.size_bytes,
        dataUrl: r.data_url,
        url: `/api/vision/images/${r.id}`,
        created_at: r.created_at,
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to load conversation images.' });
  }
});

export default router;
