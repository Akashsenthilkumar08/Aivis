import fs from 'fs';
import path from 'path';
import { Lecture, LectureChunk, LectureStatus, LectureChunkStatus } from '../../src/types/lectures';

const LECTURES_DIR = path.join(process.cwd(), '.lectures-data');
const LECTURES_INDEX = path.join(LECTURES_DIR, 'lectures.json');

// Ensure directory exists
if (!fs.existsSync(LECTURES_DIR)) {
  fs.mkdirSync(LECTURES_DIR, { recursive: true });
}

export interface LectureStore {
  [lectureId: string]: Lecture;
}

function loadStore(): LectureStore {
  if (!fs.existsSync(LECTURES_INDEX)) {
    return {};
  }
  try {
    const data = fs.readFileSync(LECTURES_INDEX, 'utf-8');
    return JSON.parse(data);
  } catch (e) {
    console.error('Failed to load lectures store:', e);
    return {};
  }
}

function saveStore(store: LectureStore): void {
  try {
    fs.writeFileSync(LECTURES_INDEX, JSON.stringify(store, null, 2), 'utf-8');
  } catch (e) {
    console.error('Failed to save lectures store:', e);
  }
}

export function createLecture(
  lectureId: string,
  fileName: string
): Lecture {
  return {
    id: lectureId,
    fileName,
    status: 'uploading',
    uploadedAt: Date.now(),
    chunks: [],
    error: undefined,
    progress: {
      currentStage: 'uploading',
      percentComplete: 0,
    },
  };
}

export function getLecture(lectureId: string): Lecture | null {
  const store = loadStore();
  return store[lectureId] || null;
}

export function getAllLectures(): Lecture[] {
  const store = loadStore();
  return Object.values(store);
}

export function saveLecture(lecture: Lecture): void {
  const store = loadStore();
  store[lecture.id] = lecture;
  saveStore(store);
}

export function updateLectureStatus(
  lectureId: string,
  status: LectureStatus,
  percentComplete?: number
): void {
  const lecture = getLecture(lectureId);
  if (!lecture) return;

  lecture.status = status;
  lecture.progress = {
    currentStage: status,
    percentComplete: percentComplete ?? (status === 'completed' ? 100 : lecture.progress.percentComplete),
  };

  saveLecture(lecture);
}

export function updateLectureError(lectureId: string, error: string): void {
  const lecture = getLecture(lectureId);
  if (!lecture) return;

  lecture.status = 'failed';
  lecture.error = error;
  lecture.progress = {
    currentStage: 'failed',
    percentComplete: lecture.progress.percentComplete,
  };

  saveLecture(lecture);
}

export function addChunkToLecture(
  lectureId: string,
  chunk: LectureChunk
): void {
  const lecture = getLecture(lectureId);
  if (!lecture) return;

  lecture.chunks.push(chunk);
  saveLecture(lecture);
}

export function updateChunkStatus(
  lectureId: string,
  chunkId: string,
  status: LectureChunkStatus,
  transcript?: string,
  error?: string
): void {
  const lecture = getLecture(lectureId);
  if (!lecture) return;

  const chunk = lecture.chunks.find((c) => c.id === chunkId);
  if (!chunk) return;

  chunk.status = status;
  if (transcript) chunk.transcript = transcript;
  if (error) chunk.error = error;

  saveLecture(lecture);
}

export function incrementChunkRetry(lectureId: string, chunkId: string): void {
  const lecture = getLecture(lectureId);
  if (!lecture) return;

  const chunk = lecture.chunks.find((c) => c.id === chunkId);
  if (!chunk) return;

  chunk.retryCount++;
  chunk.status = 'retrying';
  chunk.expiresAt = Date.now() + 60 * 60 * 1000; // Extend 1 hour

  saveLecture(lecture);
}

export function setLectureTranscript(
  lectureId: string,
  fullTranscript: string
): void {
  const lecture = getLecture(lectureId);
  if (!lecture) return;

  lecture.fullTranscript = fullTranscript;
  saveLecture(lecture);
}

export function setLectureNotes(
  lectureId: string,
  notes: string,
  keyTerms: string[],
  mcqQuiz: Lecture['mcqQuiz']
): void {
  const lecture = getLecture(lectureId);
  if (!lecture) return;

  lecture.notes = notes;
  lecture.keyTerms = keyTerms;
  lecture.mcqQuiz = mcqQuiz;
  lecture.status = 'completed';
  lecture.progress = {
    currentStage: 'completed',
    percentComplete: 100,
  };

  saveLecture(lecture);
}

export function getExpiredChunks(lectureId: string): LectureChunk[] {
  const lecture = getLecture(lectureId);
  if (!lecture) return [];

  const now = Date.now();
  return lecture.chunks.filter((c) => c.expiresAt < now && c.status === 'failed');
}

export function cleanupExpiredLectures(): void {
  const store = loadStore();
  const now = Date.now();
  const oneHourMs = 60 * 60 * 1000;

  let modified = false;
  for (const lectureId in store) {
    const lecture = store[lectureId];
    // Clean up failed lectures older than 1 hour
    if (lecture.status === 'failed' && (now - lecture.uploadedAt) > oneHourMs) {
      delete store[lectureId];
      modified = true;
    }
  }

  if (modified) {
    saveStore(store);
  }
}
