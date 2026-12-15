import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';
import ffmpegStatic from 'ffmpeg-static';

const execAsync = promisify(exec);

const FFMPEG_PATH = ffmpegStatic || 'ffmpeg';
const CHUNK_SIZE_MB = 25; // 25 MB limit per chunk
const CHUNK_SIZE_BYTES = CHUNK_SIZE_MB * 1024 * 1024;
const TARGET_BITRATE = '32k'; // For 16kHz mono = ~4KB/s = ~240KB/min
const TEMP_DIR = path.join(process.cwd(), '.lectures-temp');

// Ensure temp directory exists
if (!fs.existsSync(TEMP_DIR)) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
}

export interface ConversionResult {
  outputPath: string;
  durationMs: number;
  fileSize: number;
}

export interface ChunkInfo {
  id: string;
  index: number;
  filePath: string;
  startTime: number;
  endTime: number;
  fileSize: number;
}

/**
 * Convert audio to 16kHz mono WAV using FFmpeg
 */
export async function convertAudioTo16kHzMono(
  inputPath: string,
  outputPath: string
): Promise<ConversionResult> {
  return new Promise((resolve, reject) => {
    const cmd = `"${FFMPEG_PATH}" -i "${inputPath}" -ar 16000 -ac 1 -c:a pcm_s16le "${outputPath}"`;

    exec(cmd, { maxBuffer: 10 * 1024 * 1024 }, async (error, stdout, stderr) => {
      if (error) {
        return reject(new Error(`FFmpeg conversion failed: ${error.message}`));
      }

      try {
        const stats = fs.statSync(outputPath);
        // Extract duration from FFmpeg output or calculate from file size
        // 16kHz mono = 2 bytes per sample = 32KB/s
        const estimatedDurationMs = (stats.size / (16000 * 2)) * 1000;

        resolve({
          outputPath,
          durationMs: estimatedDurationMs,
          fileSize: stats.size,
        });
      } catch (e) {
        reject(new Error(`Failed to get output file stats: ${(e as Error).message}`));
      }
    });
  });
}

/**
 * Split audio into chunks, each under 25MB
 * Returns array of chunk info with file paths
 */
export async function splitAudioIntoChunks(
  audioPath: string,
  lectureId: string
): Promise<ChunkInfo[]> {
  const stats = fs.statSync(audioPath);
  const fileSize = stats.size;
  const chunks: ChunkInfo[] = [];

  if (fileSize <= CHUNK_SIZE_BYTES) {
    // Single chunk - no need to split
    chunks.push({
      id: `${lectureId}-chunk-0`,
      index: 0,
      filePath: audioPath,
      startTime: 0,
      endTime: Math.round(fileSize / (16000 * 2 / 1000)), // 16kHz mono = 32KB/s
      fileSize,
    });
    return chunks;
  }

  // Calculate number of chunks needed
  // For 16kHz mono PCM: 2 bytes/sample, 16000 samples/sec = 32KB/sec
  const bytesPerSecond = 32000; // 16kHz * 2 bytes
  const durationSeconds = fileSize / bytesPerSecond;
  const secondsPerChunk = (CHUNK_SIZE_BYTES / bytesPerSecond);
  const numChunks = Math.ceil(durationSeconds / secondsPerChunk);

  // Create chunks by splitting the file
  const chunkDir = path.join(TEMP_DIR, lectureId);
  if (!fs.existsSync(chunkDir)) {
    fs.mkdirSync(chunkDir, { recursive: true });
  }

  for (let i = 0; i < numChunks; i++) {
    const startTime = i * secondsPerChunk;
    const endTime = Math.min((i + 1) * secondsPerChunk, durationSeconds);
    const duration = endTime - startTime;
    const chunkPath = path.join(chunkDir, `chunk-${i}.wav`);

    // Use FFmpeg to extract segment
    await new Promise<void>((resolve, reject) => {
      const cmd = `"${FFMPEG_PATH}" -ss ${startTime} -t ${duration} -i "${audioPath}" -c copy "${chunkPath}"`;
      exec(cmd, { maxBuffer: 10 * 1024 * 1024 }, (error) => {
        if (error) {
          reject(new Error(`Failed to create chunk ${i}: ${error.message}`));
        } else {
          resolve();
        }
      });
    });

    const chunkStats = fs.statSync(chunkPath);
    chunks.push({
      id: `${lectureId}-chunk-${i}`,
      index: i,
      filePath: chunkPath,
      startTime: Math.round(startTime * 1000),
      endTime: Math.round(endTime * 1000),
      fileSize: chunkStats.size,
    });
  }

  return chunks;
}

/**
 * Clean up temporary files for a lecture
 */
export function cleanupLectureTemp(lectureId: string): void {
  const chunkDir = path.join(TEMP_DIR, lectureId);
  if (fs.existsSync(chunkDir)) {
    try {
      fs.rmSync(chunkDir, { recursive: true, force: true });
    } catch (e) {
      console.warn(`Failed to cleanup temp directory for ${lectureId}:`, e);
    }
  }
}

/**
 * Clean up expired temporary files (older than 1 hour)
 */
export function cleanupExpiredTemp(): void {
  const now = Date.now();
  const oneHourMs = 60 * 60 * 1000;

  if (!fs.existsSync(TEMP_DIR)) return;

  const entries = fs.readdirSync(TEMP_DIR);
  for (const entry of entries) {
    const fullPath = path.join(TEMP_DIR, entry);
    const stats = fs.statSync(fullPath);
    if (now - stats.mtimeMs > oneHourMs) {
      try {
        fs.rmSync(fullPath, { recursive: true, force: true });
        console.log(`Cleaned up expired temp: ${entry}`);
      } catch (e) {
        console.warn(`Failed to cleanup expired temp ${entry}:`, e);
      }
    }
  }
}

/**
 * Run periodic cleanup of expired temp files (every 30 minutes)
 */
export function startPeriodicCleanup(): NodeJS.Timeout {
  return setInterval(() => {
    cleanupExpiredTemp();
  }, 30 * 60 * 1000);
}
