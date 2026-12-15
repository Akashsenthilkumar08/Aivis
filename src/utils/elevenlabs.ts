/**
 * ElevenLabs TTS integration with hard daily quota (5 reads/day).
 * Uses ElevenLabs API for text-to-speech.
 * STT uses the browser's Web Speech API (no ElevenLabs credits consumed).
 */

// ─── Config ───────────────────────────────────────────────────────────────────

const ELEVENLABS_API_KEY = import.meta.env.VITE_ELEVENLABS_API_KEY as string;
// A natural, warm voice — "Rachel" (ElevenLabs default)
const DEFAULT_VOICE_ID = '21m00Tcm4TlvDq8ikWAM';
const TTS_MODEL = 'eleven_monolingual_v1';

// ─── Daily Quota ──────────────────────────────────────────────────────────────

export const MAX_TTS_READS_PER_DAY = 5;
const TTS_QUOTA_KEY = 'nexus_tts_quota_v1';

interface TtsQuotaStore {
  date: string;   // "YYYY-MM-DD"
  used: number;
}

function todayString(): string {
  return new Date().toISOString().slice(0, 10); // "2024-01-15"
}

function loadStore(): TtsQuotaStore {
  try {
    const raw = localStorage.getItem(TTS_QUOTA_KEY);
    if (!raw) return { date: todayString(), used: 0 };
    const store: TtsQuotaStore = JSON.parse(raw);
    // Reset if it's a new day
    if (store.date !== todayString()) {
      return { date: todayString(), used: 0 };
    }
    return store;
  } catch {
    return { date: todayString(), used: 0 };
  }
}

function saveStore(store: TtsQuotaStore): void {
  try {
    localStorage.setItem(TTS_QUOTA_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

export interface TtsQuotaInfo {
  used: number;
  remaining: number;
  max: number;
  canSpeak: boolean;
}

export function getTtsQuota(): TtsQuotaInfo {
  const store = loadStore();
  const used = store.used;
  const remaining = Math.max(0, MAX_TTS_READS_PER_DAY - used);
  return {
    used,
    remaining,
    max: MAX_TTS_READS_PER_DAY,
    canSpeak: remaining > 0,
  };
}

function consumeTtsCredit(): void {
  const store = loadStore();
  store.used = Math.min(store.used + 1, MAX_TTS_READS_PER_DAY);
  saveStore(store);
}

// ─── TTS Audio playback state ─────────────────────────────────────────────────

let currentAudio: HTMLAudioElement | null = null;

export function stopCurrentSpeech(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = '';
    currentAudio = null;
  }
}

export function isSpeechPlaying(): boolean {
  return currentAudio !== null && !currentAudio.paused;
}

// ─── ElevenLabs TTS ───────────────────────────────────────────────────────────

/**
 * Speaks `text` using ElevenLabs TTS.
 * Hard-blocks if daily quota (5 reads) is exhausted.
 * Throws an error if quota is exceeded so the caller can show UI feedback.
 */
export async function speakWithElevenLabs(
  text: string,
  voiceId: string = DEFAULT_VOICE_ID
): Promise<void> {
  // Hard quota check — no fallback
  const quota = getTtsQuota();
  if (!quota.canSpeak) {
    throw new Error(`QUOTA_EXCEEDED: You have used all ${MAX_TTS_READS_PER_DAY} voice reads for today. Come back tomorrow!`);
  }

  if (!ELEVENLABS_API_KEY) {
    throw new Error('ElevenLabs API key is not configured.');
  }

  // Stop any currently playing speech
  stopCurrentSpeech();

  // Truncate to 500 chars to avoid burning quota on huge messages
  const truncated = text
    .replace(/```[\s\S]*?```/g, 'Code block.') // replace code blocks
    .replace(/[#*`_>]/g, '')                   // strip markdown symbols
    .trim()
    .slice(0, 500);

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: {
      'xi-api-key': ELEVENLABS_API_KEY,
      'Content-Type': 'application/json',
      'Accept': 'audio/mpeg',
    },
    body: JSON.stringify({
      text: truncated,
      model_id: TTS_MODEL,
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.75,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`ElevenLabs API error ${res.status}: ${errText}`);
  }

  // Consume quota only after a successful API call
  consumeTtsCredit();

  const audioBlob = await res.blob();
  const audioUrl = URL.createObjectURL(audioBlob);
  const audio = new Audio(audioUrl);
  currentAudio = audio;

  audio.onended = () => {
    URL.revokeObjectURL(audioUrl);
    if (currentAudio === audio) currentAudio = null;
  };

  audio.onerror = () => {
    URL.revokeObjectURL(audioUrl);
    if (currentAudio === audio) currentAudio = null;
  };

  await audio.play();
}

// ─── Speech-to-Text (browser Web Speech API — free, no quota) ─────────────────

export type SttStatus = 'idle' | 'listening' | 'error' | 'unsupported';

export interface SttController {
  stop: () => void;
}

/**
 * Starts browser-native speech recognition (no ElevenLabs credits used).
 * Calls `onResult` with the final transcript.
 * Calls `onStatusChange` with the current status.
 */
export function startSpeechToText(
  onResult: (transcript: string) => void,
  onStatusChange: (status: SttStatus) => void
): SttController {
  const SpeechRecognition =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  if (!SpeechRecognition) {
    onStatusChange('unsupported');
    return { stop: () => {} };
  }

  const recognition = new SpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = 'en-US';

  recognition.onstart = () => onStatusChange('listening');
  recognition.onend = () => onStatusChange('idle');
  recognition.onerror = () => onStatusChange('error');
  recognition.onresult = (event: any) => {
    const transcript: string = event.results[0]?.[0]?.transcript || '';
    if (transcript) onResult(transcript);
  };

  recognition.start();
  return { stop: () => recognition.stop() };
}
