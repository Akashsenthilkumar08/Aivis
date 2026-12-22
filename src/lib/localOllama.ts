export interface LocalOllamaModel {
  id: string;
  name: string;
  sizeBytes?: number;
}

const DEFAULT_OLLAMA_LOCAL_URL = 'http://127.0.0.1:11434';

/**
 * Checks if Ollama is reachable directly from the user's browser.
 * Note: For HTTPS origins like Render, browsers allow http://127.0.0.1 in most
 * Chromium browsers, provided Ollama allows the origin (OLLAMA_ORIGINS=*).
 */
export async function probeBrowserOllama(
  baseUrl = DEFAULT_OLLAMA_LOCAL_URL
): Promise<LocalOllamaModel[] | null> {
  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const raw: any[] = Array.isArray(data?.models) ? data.models : [];
    const models = raw
      .filter((m) => typeof m?.name === 'string' && m.name.trim())
      .map((m) => ({
        id: String(m.name).trim(),
        name: String(m.name).trim(),
        sizeBytes: typeof m.size === 'number' ? m.size : undefined,
      }));
    return models.length > 0 ? models : null;
  } catch {
    return null;
  }
}

/**
 * Picks the best available local Llama model.
 */
export function pickBestLocalLlama(models: LocalOllamaModel[]): string {
  const latest = models.find((m) => m.id.toLowerCase() === 'llama3.2:latest');
  if (latest) return latest.id;
  const fast1b = models.find((m) => m.id.toLowerCase() === 'llama3.2:1b');
  if (fast1b) return fast1b.id;
  const anyLlama = models.find((m) => m.id.toLowerCase().includes('llama'));
  return anyLlama?.id || models[0].id;
}

/**
 * Calls local Ollama directly from the browser as an offline fallback when
 * the cloud backend is unreachable ("Failed to fetch").
 */
export async function callBrowserOllamaChat(
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
  preferredModel?: string,
  baseUrl = DEFAULT_OLLAMA_LOCAL_URL
): Promise<{ content: string; model: string }> {
  const models = await probeBrowserOllama(baseUrl);
  if (!models || models.length === 0) {
    throw new Error('Local Ollama is not reachable from the browser.');
  }

  const model =
    preferredModel && models.some((m) => m.id === preferredModel)
      ? preferredModel
      : pickBestLocalLlama(models);

  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(90_000),
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      keep_alive: '30m',
      options: { num_ctx: 4096, temperature: 0.6 },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Ollama error (${res.status}): ${errText || res.statusText}`);
  }

  const data: any = await res.json();
  const content = typeof data?.message?.content === 'string' ? data.message.content.trim() : '';
  return {
    content: content || 'Empty response from local Ollama model.',
    model: data?.model || model,
  };
}
