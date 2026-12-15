import React, { useState, useRef } from "react";
import { Upload, FileAudio, Loader2, Download, RefreshCw, CheckCircle, XCircle, FileText } from "lucide-react";

interface LectureJob {
  id: string;
  fileName: string;
  status: "uploading" | "processing" | "completed" | "failed";
  progress: number;
  stage: string;
  transcript?: string;
  notes?: string;
  keyTerms?: string[];
  error?: string;
}

export function LectureNotesPanel() {
  const [currentJob, setCurrentJob] = useState<LectureJob | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pollIntervalRef = useRef<number | null>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/api/lectures/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Upload failed");
      }

      const data = await response.json();
      setCurrentJob({
        id: data.lectureId,
        fileName: file.name,
        status: "processing",
        progress: data.progress || 0,
        stage: data.stage || "Processing...",
      });

      startPolling(data.lectureId);
    } catch (error) {
      console.error("Upload error:", error);
      alert("Failed to upload recording. Please try again.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const startPolling = (lectureId: string) => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
    }

    const poll = async () => {
      try {
        const response = await fetch(`/api/lectures/${lectureId}`);
        if (!response.ok) return;

        const data = await response.json();
        setCurrentJob({
          id: data.id,
          fileName: data.fileName,
          status: data.status,
          progress: data.progress || 0,
          stage: data.stage || "",
          transcript: data.transcript,
          notes: data.notes,
          keyTerms: data.keyTerms,
          error: data.error,
        });

        if (data.status === "completed" || data.status === "failed") {
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
        }
      } catch (error) {
        console.error("Polling error:", error);
      }
    };

    poll();
    pollIntervalRef.current = window.setInterval(poll, 3000);
  };

  const handleRetry = async () => {
    if (!currentJob) return;

    try {
      const response = await fetch(`/api/lectures/${currentJob.id}/retry`, {
        method: "POST",
      });

      if (response.ok) {
        startPolling(currentJob.id);
      }
    } catch (error) {
      console.error("Retry error:", error);
    }
  };

  const handleDownload = () => {
    if (!currentJob) return;
    window.open(`/api/lectures/${currentJob.id}/download`, "_blank");
  };

  const handleNewUpload = () => {
    setCurrentJob(null);
    setShowTranscript(false);
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  };

  return (
    <div className="flex h-full flex-col bg-[var(--background)] text-[var(--text)]">
      {/* Header */}
      <div className="border-b border-[var(--border)] p-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <FileAudio className="w-5 h-5" />
          Lecture to Notes
        </h2>
        <p className="text-sm text-[var(--muted)] mt-1">
          Upload a lecture recording to generate notes and quiz
        </p>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!currentJob ? (
          // Upload area
          <div className="border-2 border-dashed border-[var(--border)] rounded-lg p-8 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,video/*,.mp3,.wav,.m4a,.mp4,.webm,.ogg"
              onChange={handleFileSelect}
              className="hidden"
              disabled={isUploading}
            />
            
            <div className="flex flex-col items-center gap-4">
              {isUploading ? (
                <Loader2 className="w-12 h-12 animate-spin text-[var(--signal)]" />
              ) : (
                <Upload className="w-12 h-12 text-[var(--muted)]" />
              )}
              
              <div>
                <h3 className="font-medium mb-1">
                  {isUploading ? "Uploading..." : "Upload Recording"}
                </h3>
                <p className="text-sm text-[var(--muted)]">
                  MP3, WAV, M4A, MP4, WebM, or OGG (max 500MB)
                </p>
              </div>

              {!isUploading && (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 bg-[var(--signal)] text-white rounded-lg hover:opacity-90 transition-opacity"
                >
                  Choose File
                </button>
              )}
            </div>
          </div>
        ) : (
          // Processing/Results area
          <div className="space-y-4">
            {/* Status Card */}
            <div className="border border-[var(--border)] rounded-lg p-4">
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <FileAudio className="w-4 h-4" />
                    <span className="font-medium text-sm">{currentJob.fileName}</span>
                  </div>
                  <p className="text-xs text-[var(--muted)]">{currentJob.stage}</p>
                </div>

                {currentJob.status === "completed" && (
                  <CheckCircle className="w-5 h-5 text-green-500 shrink-0" />
                )}
                {currentJob.status === "failed" && (
                  <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                )}
                {currentJob.status === "processing" && (
                  <Loader2 className="w-5 h-5 animate-spin text-[var(--signal)] shrink-0" />
                )}
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-[var(--surface)] rounded-full h-2 overflow-hidden">
                <div
                  className="bg-[var(--signal)] h-full transition-all duration-300"
                  style={{ width: `${currentJob.progress}%` }}
                />
              </div>
              <p className="text-xs text-[var(--muted)] mt-1 text-right">
                {currentJob.progress}%
              </p>

              {currentJob.error && (
                <div className="mt-3 p-2 bg-red-500/10 border border-red-500/20 rounded text-sm text-red-600 dark:text-red-400">
                  {currentJob.error}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              {currentJob.status === "completed" && (
                <>
                  <button
                    onClick={handleDownload}
                    className="flex-1 px-3 py-2 bg-[var(--signal)] text-white rounded-lg hover:opacity-90 transition-opacity text-sm flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Download Markdown
                  </button>
                  <button
                    onClick={() => setShowTranscript(!showTranscript)}
                    className="px-3 py-2 border border-[var(--border)] rounded-lg hover:bg-[var(--surface)] transition-colors text-sm"
                  >
                    <FileText className="w-4 h-4" />
                  </button>
                </>
              )}
              
              {currentJob.status === "failed" && (
                <button
                  onClick={handleRetry}
                  className="flex-1 px-3 py-2 border border-[var(--border)] rounded-lg hover:bg-[var(--surface)] transition-colors text-sm flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Retry
                </button>
              )}

              <button
                onClick={handleNewUpload}
                className="px-3 py-2 border border-[var(--border)] rounded-lg hover:bg-[var(--surface)] transition-colors text-sm"
              >
                New Upload
              </button>
            </div>

            {/* Notes Preview */}
            {currentJob.status === "completed" && currentJob.notes && (
              <div className="border border-[var(--border)] rounded-lg p-4 space-y-3">
                <h3 className="font-semibold text-sm flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  Generated Notes
                </h3>
                
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <div 
                    className="text-xs space-y-2 max-h-[300px] overflow-y-auto"
                    dangerouslySetInnerHTML={{ 
                      __html: currentJob.notes
                        .split('\n')
                        .map(line => {
                          if (line.startsWith('# ')) return `<h1 class="text-base font-bold mt-2">${line.slice(2)}</h1>`;
                          if (line.startsWith('## ')) return `<h2 class="text-sm font-semibold mt-2">${line.slice(3)}</h2>`;
                          if (line.startsWith('- ')) return `<li class="ml-4">${line.slice(2)}</li>`;
                          return `<p>${line}</p>`;
                        })
                        .join('')
                    }}
                  />
                </div>

                {currentJob.keyTerms && currentJob.keyTerms.length > 0 && (
                  <div className="pt-2 border-t border-[var(--border)]">
                    <p className="text-xs font-medium mb-2">Key Terms ({currentJob.keyTerms.length})</p>
                    <div className="flex flex-wrap gap-1">
                      {currentJob.keyTerms.slice(0, 10).map((term, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-1 bg-[var(--surface)] rounded text-xs"
                        >
                          {term}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Transcript */}
            {showTranscript && currentJob.transcript && (
              <div className="border border-[var(--border)] rounded-lg p-4">
                <h3 className="font-semibold text-sm mb-3">Transcript</h3>
                <div className="text-xs text-[var(--muted)] max-h-[200px] overflow-y-auto whitespace-pre-wrap">
                  {currentJob.transcript}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
