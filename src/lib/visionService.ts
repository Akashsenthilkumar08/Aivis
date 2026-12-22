import { getActiveAuthToken } from './authService';

export interface VisionImageInput {
  dataUrl: string;
  name?: string;
}

export interface SavedVisionImage {
  id: string;
  mimeType: string;
  filename: string;
  sizeBytes: number;
  url: string;
  dataUrl?: string;
}

export async function analyzeImagesWithAI(payload: {
  conversationId?: string;
  prompt: string;
  images: VisionImageInput[];
}): Promise<{ reply: string; model: string; images: SavedVisionImage[] }> {
  const token = await getActiveAuthToken();
  if (!token) {
    throw new Error('Authentication required. Please sign in to analyze images.');
  }

  const res = await fetch('/api/vision/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Vision analysis failed (${res.status}).`);
  }
  return data;
}

export async function fetchConversationImages(
  conversationId: string
): Promise<Array<{ id: string; message_id: string | null; url: string; dataUrl?: string; filename: string; mime_type: string }>> {
  const token = await getActiveAuthToken();
  if (!token) return [];
  const res = await fetch(`/api/vision/conversations/${encodeURIComponent(conversationId)}/images`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => ({}));
  return Array.isArray(data?.images) ? data.images : [];
}
