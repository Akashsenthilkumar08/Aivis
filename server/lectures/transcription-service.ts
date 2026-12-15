import fs from 'fs';
import Groq from 'groq-sdk';
import { updateChunkStatus, getLecture } from './lecture-store';

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

export interface TranscriptionResult {
  success: boolean;
  transcript?: string;
  error?: string;
}

async function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Transcribe an audio chunk using Groq Whisper
 */
export async function transcribeChunk(
  groqClient: Groq,
  lectureId: string,
  chunkId: string,
  audioPath: string
): Promise<TranscriptionResult> {
  if (!fs.existsSync(audioPath)) {
    updateChunkStatus(lectureId, chunkId, 'failed', undefined, 'Audio file not found');
    return {
      success: false,
      error: 'Audio file not found',
    };
  }

  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      updateChunkStatus(lectureId, chunkId, attempt > 1 ? 'retrying' : 'processing');

      const audioBuffer = fs.readFileSync(audioPath);
      const audioBlob = new Blob([audioBuffer], { type: 'audio/wav' });

      // Create a File-like object for Groq
      const file = new File([audioBlob], 'audio.wav', { type: 'audio/wav' });

      const transcription = await groqClient.audio.transcriptions.create({
        file,
        model: 'whisper-large-v3-turbo',
      });

      updateChunkStatus(lectureId, chunkId, 'transcribed', transcription.text);

      return {
        success: true,
        transcript: transcription.text,
      };
    } catch (error) {
      lastError = error as Error;
      console.warn(
        `Transcription attempt ${attempt}/${MAX_RETRIES} failed for chunk ${chunkId}:`,
        lastError.message
      );

      if (attempt < MAX_RETRIES) {
        await delay(RETRY_DELAY_MS);
      }
    }
  }

  const errorMsg = lastError?.message || 'Unknown transcription error';
  updateChunkStatus(lectureId, chunkId, 'failed', undefined, errorMsg);

  return {
    success: false,
    error: errorMsg,
  };
}

/**
 * Join transcripts from all chunks in order
 */
export function joinTranscripts(lectureId: string): string {
  const lecture = getLecture(lectureId);
  if (!lecture) return '';

  return lecture.chunks
    .sort((a, b) => a.index - b.index)
    .filter((c) => c.transcript)
    .map((c) => c.transcript || '')
    .join(' ');
}
