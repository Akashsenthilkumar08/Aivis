export type LectureChunkStatus = "pending" | "processing" | "transcribed" | "failed" | "retrying";

export interface LectureChunk {
  id: string;
  index: number;
  status: LectureChunkStatus;
  filePath?: string;
  startTime?: number; // ms
  endTime?: number; // ms
  transcript?: string;
  error?: string;
  retryCount: number;
  createdAt: number;
  expiresAt: number; // 1 hour from creation
}

export type LectureStatus = 
  | "uploading"
  | "converting"
  | "chunking"
  | "transcribing"
  | "generating"
  | "completed"
  | "failed";

export interface Lecture {
  id: string;
  fileName: string;
  status: LectureStatus;
  uploadedAt: number;
  chunks: LectureChunk[];
  fullTranscript?: string;
  notes?: string;
  keyTerms?: string[];
  mcqQuiz?: {
    questions: Array<{
      id: string;
      question: string;
      options: string[];
      correctAnswer: string;
      explanation?: string;
    }>;
  };
  error?: string;
  progress: {
    currentStage: LectureStatus;
    percentComplete: number; // 0-100
  };
}

export interface LectureUploadResponse {
  lectureId: string;
  status: LectureStatus;
  message: string;
}

export interface LectureStatusResponse {
  lecture: Lecture;
  isComplete: boolean;
}

export interface LectureChunkRetryRequest {
  lectureId: string;
  chunkId: string;
}

export interface LectureDownloadResponse {
  fileName: string;
  content: string;
  mimeType: "text/markdown" | "application/json";
}
