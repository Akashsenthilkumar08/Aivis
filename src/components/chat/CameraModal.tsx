import React, { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Camera,
  X,
  RefreshCw,
  RotateCcw,
  Check,
  AlertCircle,
  Loader2,
  Upload,
} from "lucide-react";

export interface CapturedImageResult {
  file: File;
  dataUrl: string;
}

interface CameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (result: CapturedImageResult) => void;
  onUploadClick?: () => void;
}

const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.85;

/**
 * Compresses an image canvas / File into a high-clarity JPEG File + data URL
 * so uploads stay fast without noticeably degrading text/diagram readability.
 */
function canvasToCompressedImage(
  source: HTMLVideoElement,
  filename = `camera_${Date.now()}.jpg`
): Promise<CapturedImageResult> {
  return new Promise((resolve, reject) => {
    const srcW = source.videoWidth || 1280;
    const srcH = source.videoHeight || 720;
    const scale = Math.min(1, MAX_DIMENSION / Math.max(srcW, srcH));
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement("canvas");
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Could not initialize image canvas."));
      return;
    }

    ctx.drawImage(source, 0, 0, dstW, dstH);
    const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to encode captured image."));
          return;
        }
        const file = new File([blob], filename, { type: "image/jpeg" });
        resolve({ file, dataUrl });
      },
      "image/jpeg",
      JPEG_QUALITY
    );
  });
}

export const CameraModal: React.FC<CameraModalProps> = ({
  isOpen,
  onClose,
  onCapture,
  onUploadClick,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [captured, setCaptured] = useState<CapturedImageResult | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopStream();
      setError(null);
      setIsInitializing(true);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setIsInitializing(false);
        setError("Camera access is not supported in this browser or requires HTTPS.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        // Check if device has multiple video inputs (front + rear)
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === "videoinput");
          setHasMultipleCameras(videoInputs.length > 1);
        } catch {
          setHasMultipleCameras(false);
        }
      } catch (err: any) {
        const name = String(err?.name || "");
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setError(
            "Camera permission was denied. Please allow camera access in your browser settings and try again."
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setError("No camera was found on this device. You can upload an image from your gallery instead.");
        } else if (name === "NotReadableError" || name === "TrackStartError") {
          setError("Your camera is already in use by another application. Close it and try again.");
        } else {
          setError(err?.message || "Could not start the camera. Please try again.");
        }
      } finally {
        setIsInitializing(false);
      }
    },
    [stopStream]
  );

  // Start camera only when modal opens; strictly stop tracks when closing or unmounting
  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCaptured(null);
      setError(null);
      return;
    }

    if (!captured) {
      startCamera(facingMode);
    }

    return () => {
      stopStream();
    };
  }, [isOpen, facingMode, captured, startCamera, stopStream]);

  // Escape key closes modal cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCapturePhoto = async () => {
    if (!videoRef.current) return;
    try {
      const result = await canvasToCompressedImage(videoRef.current);
      stopStream();
      setCaptured(result);
    } catch (err: any) {
      setError(err?.message || "Failed to capture photo.");
    }
  };

  const handleRetake = () => {
    setCaptured(null);
    setError(null);
  };

  const handleConfirm = () => {
    if (!captured) return;
    onCapture(captured);
    stopStream();
    setCaptured(null);
    onClose();
  };

  const handleSwitchCamera = () => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Camera capture"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
            <Camera className="size-4 text-[var(--accent)]" />
            <span>{captured ? "Preview photo" : "Take a photo"}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {onUploadClick && (
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  onClose();
                  onUploadClick();
                }}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-hover)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <Upload className="size-3.5" />
                <span>Upload</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close camera"
              className="flex size-8 items-center justify-center rounded-lg text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Camera / Preview Viewport */}
        <div className="relative aspect-[4/3] w-full bg-black flex items-center justify-center overflow-hidden">
          {captured ? (
            <img
              src={captured.dataUrl}
              alt="Captured preview"
              className="h-full w-full object-contain"
            />
          ) : error ? (
            <div className="flex max-w-sm flex-col items-center gap-3 px-6 text-center">
              <div className="flex size-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
                <AlertCircle className="size-6" />
              </div>
              <p className="text-sm text-slate-200 leading-relaxed">{error}</p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => startCamera(facingMode)}
                  className="rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
                >
                  Try again
                </button>
                {onUploadClick && (
                  <button
                    type="button"
                    onClick={() => {
                      stopStream();
                      onClose();
                      onUploadClick();
                    }}
                    className="rounded-lg border border-white/20 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    Upload from gallery
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-cover ${facingMode === "user" ? "scale-x-[-1]" : ""}`}
              />
              {isInitializing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-slate-200">
                  <Loader2 className="size-6 animate-spin text-[var(--accent)]" />
                  <span className="text-xs">Starting camera...</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-3.5 bg-[var(--surface)]">
          {captured ? (
            <>
              <button
                type="button"
                onClick={handleRetake}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <RotateCcw className="size-3.5" />
                <span>Retake</span>
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
              >
                <Check className="size-3.5" />
                <span>Attach &amp; ask AI</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleSwitchCamera}
                disabled={isInitializing || !!error || !hasMultipleCameras}
                title={hasMultipleCameras ? "Switch camera" : "Only one camera detected"}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <RefreshCw className="size-3.5" />
                <span className="hidden sm:inline">Switch camera</span>
              </button>

              <button
                type="button"
                onClick={handleCapturePhoto}
                disabled={isInitializing || !!error}
                aria-label="Capture photo"
                className="flex size-12 items-center justify-center rounded-full border-2 border-[var(--text)] bg-[var(--accent)] text-[var(--accent-contrast)] shadow-lg hover:scale-105 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed transition-transform cursor-pointer"
              >
                <Camera className="size-5" />
              </button>

              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
