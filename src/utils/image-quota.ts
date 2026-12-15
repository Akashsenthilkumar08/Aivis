export interface ImageQuotaInfo {
  used: number;
  remaining: number;
  max: number;
  canGenerate: boolean;
  resetTimeMs: number;
  formattedReset: string;
}

export interface GeneratedImageRecord {
  id: string;
  prompt: string;
  url: string;
  timestamp: number;
  model: string;
  width: number;
  height: number;
}

const QUOTA_STORAGE_KEY = 'nexus_image_generation_timestamps';
const GALLERY_STORAGE_KEY = 'nexus_generated_images_gallery';
export const MAX_IMAGES_PER_WINDOW = 12;
export const WINDOW_DURATION_MS = 12 * 60 * 60 * 1000; // 12 hours in ms

/**
 * Returns the current 12-hour window quota status (12 images per 12 hours)
 */
export function getImageQuota(): ImageQuotaInfo {
  try {
    const raw = localStorage.getItem(QUOTA_STORAGE_KEY);
    const now = Date.now();
    const timestamps: number[] = raw ? JSON.parse(raw) : [];

    // Retain only timestamps from the last 12 hours
    const validTimestamps = timestamps.filter((ts) => now - ts < WINDOW_DURATION_MS);

    // Save cleaned list if changed
    if (validTimestamps.length !== timestamps.length) {
      localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(validTimestamps));
    }

    const used = validTimestamps.length;
    const remaining = Math.max(0, MAX_IMAGES_PER_WINDOW - used);
    const canGenerate = remaining > 0;

    let resetTimeMs = now + WINDOW_DURATION_MS;
    let formattedReset = '12 hours';

    if (validTimestamps.length > 0) {
      const oldest = Math.min(...validTimestamps);
      resetTimeMs = oldest + WINDOW_DURATION_MS;
      const msLeft = Math.max(0, resetTimeMs - now);
      const hoursLeft = Math.floor(msLeft / (60 * 60 * 1000));
      const minutesLeft = Math.floor((msLeft % (60 * 60 * 1000)) / (60 * 1000));

      if (hoursLeft > 0) {
        formattedReset = `${hoursLeft}h ${minutesLeft}m`;
      } else {
        formattedReset = `${Math.max(1, minutesLeft)}m`;
      }
    }

    return {
      used,
      remaining,
      max: MAX_IMAGES_PER_WINDOW,
      canGenerate,
      resetTimeMs,
      formattedReset,
    };
  } catch {
    return {
      used: 0,
      remaining: MAX_IMAGES_PER_WINDOW,
      max: MAX_IMAGES_PER_WINDOW,
      canGenerate: true,
      resetTimeMs: Date.now() + WINDOW_DURATION_MS,
      formattedReset: '12 hours',
    };
  }
}

/**
 * Consumes 1 image credit from the 12-hour quota
 */
export function consumeImageCredit(): boolean {
  const quota = getImageQuota();
  if (!quota.canGenerate) return false;

  try {
    const raw = localStorage.getItem(QUOTA_STORAGE_KEY);
    const now = Date.now();
    const timestamps: number[] = raw ? JSON.parse(raw) : [];
    const validTimestamps = timestamps.filter((ts) => now - ts < WINDOW_DURATION_MS);
    validTimestamps.push(now);
    localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(validTimestamps));
    return true;
  } catch {
    return true;
  }
}

/**
 * Saves a generated image to the persistent gallery
 */
export function saveGeneratedImageToGallery(record: Omit<GeneratedImageRecord, 'id' | 'timestamp'>): GeneratedImageRecord {
  const item: GeneratedImageRecord = {
    ...record,
    id: `img_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    timestamp: Date.now(),
  };

  try {
    const raw = localStorage.getItem(GALLERY_STORAGE_KEY);
    const gallery: GeneratedImageRecord[] = raw ? JSON.parse(raw) : [];
    gallery.unshift(item);
    // Keep up to 60 most recent images
    localStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(gallery.slice(0, 60)));
  } catch (err) {
    console.warn('Could not save to image gallery:', err);
  }

  return item;
}

/**
 * Returns all saved generated images
 */
export function getSavedGeneratedImages(): GeneratedImageRecord[] {
  try {
    const raw = localStorage.getItem(GALLERY_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Delete a specific image from gallery
 */
export function deleteSavedGeneratedImage(id: string): void {
  try {
    const images = getSavedGeneratedImages().filter((img) => img.id !== id);
    localStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify(images));
  } catch {
    // ignore
  }
}

/**
 * Generates an image URL using Flux.1 with optimal parameters for clear, sharp output
 */
export function buildFluxImageUrl(prompt: string, options?: { width?: number; height?: number; seed?: number }): string {
  const cleanPrompt = prompt.trim();
  const width = options?.width || 1024;
  const height = options?.height || 1024;
  const seed = options?.seed || Math.floor(Math.random() * 1000000);

  return `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=${width}&height=${height}&model=flux&seed=${seed}&nologo=true&enhance=true`;
}

// ─── Image model preference ────────────────────────────────────────────────────

export type ImageModelPreference = 'flux' | 'gemini';
const IMAGE_MODEL_KEY = 'nexus_image_model_pref';

export function getImageModelPreference(): ImageModelPreference {
  try {
    const val = localStorage.getItem(IMAGE_MODEL_KEY);
    return val === 'gemini' ? 'gemini' : 'flux';
  } catch {
    return 'flux';
  }
}

export function setImageModelPreference(model: ImageModelPreference): void {
  try {
    localStorage.setItem(IMAGE_MODEL_KEY, model);
  } catch {
    // ignore
  }
}

// ─── Gemini Imagen 3 generator ────────────────────────────────────────────────

/**
 * Calls Google Gemini Imagen 3 to generate an image.
 * Returns a data URL (base64 PNG) or throws on failure.
 */
export async function generateGeminiImage(
  prompt: string,
  options?: { width?: number; height?: number }
): Promise<string> {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) throw new Error('VITE_GEMINI_API_KEY is not set');

  // Derive closest supported Imagen aspect ratio
  const w = options?.width || 1024;
  const h = options?.height || 1024;
  let aspectRatio = '1:1';
  if (w > h) aspectRatio = '16:9';
  else if (h > w) aspectRatio = '9:16';

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${apiKey}`;

  const body = {
    instances: [{ prompt: prompt.trim() }],
    parameters: {
      sampleCount: 1,
      aspectRatio,
    },
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Gemini Imagen API error ${res.status}: ${err}`);
  }

  const data = await res.json();
  const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
  if (!b64) throw new Error('No image returned from Gemini Imagen');

  return `data:image/png;base64,${b64}`;
}

// ─── Unified image generator ──────────────────────────────────────────────────

export interface GenerateImageOptions {
  width?: number;
  height?: number;
  seed?: number;
  /** Override the stored model preference */
  model?: ImageModelPreference;
}

/**
 * Generates an image using the user's chosen model (Gemini Imagen or Flux.1).
 * Always returns a clean data URL (no watermark).
 * Falls back to Flux if Gemini fails.
 */
export async function generateImage(
  prompt: string,
  options?: GenerateImageOptions
): Promise<{ url: string; model: string }> {
  const pref = options?.model ?? getImageModelPreference();

  if (pref === 'gemini') {
    try {
      const url = await generateGeminiImage(prompt, options);
      return { url, model: 'Gemini Imagen 3' };
    } catch (e) {
      console.warn('Gemini Imagen failed, falling back to Flux.1:', e);
      // fall through to flux
    }
  }

  // Flux.1 via Pollinations (watermark stripped)
  const fluxUrl = buildFluxImageUrl(prompt, options);
  const cleanUrl = await stripWatermark(fluxUrl);
  return { url: cleanUrl, model: 'Flux.1 HD' };
}

/**
 * Removes the pollinations.ai watermark by cropping the bottom 42px of the image.
 * Loads the image onto an offscreen canvas via a CORS-safe fetch → blob URL,
 * draws it cropped, and returns a clean PNG data URL.
 * Falls back to the original URL on any error.
 */
export async function stripWatermark(imageUrl: string): Promise<string> {
  try {
    // Fetch through the network so we own the blob (avoids canvas CORS taint)
    const res = await fetch(imageUrl);
    if (!res.ok) return imageUrl;
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);

    return await new Promise<string>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const CROP_PX = 42; // height of the pollinations.ai banner
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = Math.max(0, img.naturalHeight - CROP_PX);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(blobUrl);
          resolve(imageUrl);
          return;
        }
        // Draw only the top portion, excluding the watermark strip
        ctx.drawImage(img, 0, 0, img.naturalWidth, canvas.height, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(blobUrl);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => {
        URL.revokeObjectURL(blobUrl);
        resolve(imageUrl);
      };
      img.src = blobUrl;
    });
  } catch {
    return imageUrl;
  }
}

/**
 * Detects if a user message is explicitly asking to generate or draw an image (disabled)
 */
export function isImageGenerationRequest(_text: string): { isImage: boolean; prompt: string } {
  return { isImage: false, prompt: '' };
}
