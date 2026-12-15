/**
 * VideoPreview Component - Phase 1
 * Displays real-time camera or screen share feed with toggle controls.
 * Integrates with VideoCapture to send frames to Live agent.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Monitor, MonitorOff, Loader2, AlertCircle } from 'lucide-react';
import { VideoCapture, type VideoCaptureMode } from '../live/videoCapture';

export interface VideoPreviewProps {
  onFrameCapture: (base64: string, mode: VideoCaptureMode) => void;
  onStatusChange?: (status: 'idle' | 'requesting' | 'capturing' | 'stopped' | 'error') => void;
  onError?: (error: Error) => void;
  quality?: number;
}

export const VideoPreview: React.FC<VideoPreviewProps> = ({
  onFrameCapture,
  onStatusChange,
  onError,
  quality = 0.65,
}) => {
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frameCount, setFrameCount] = useState(0);

  const videoRef = useRef<HTMLVideoElement>(null);
  const captureRef = useRef<VideoCapture | null>(null);
  const modeRef = useRef<VideoCaptureMode | null>(null);

  // Initialize VideoCapture instance
  useEffect(() => {
    if (!captureRef.current) {
      captureRef.current = new VideoCapture();
    }
    return () => {
      captureRef.current?.stop();
    };
  }, []);

  const updateStatus = useCallback(
    (status: 'idle' | 'requesting' | 'capturing' | 'stopped' | 'error') => {
      onStatusChange?.(status);
    },
    [onStatusChange]
  );

  const handleCameraToggle = useCallback(async () => {
    if (cameraOn) {
      // Stop camera
      console.log('[VideoPreview] Stopping camera');
      captureRef.current?.stop();
      setCameraOn(false);
      setFrameCount(0);
      modeRef.current = null;
      updateStatus('stopped');
    } else {
      // Start camera
      if (screenOn) {
        console.warn('[VideoPreview] Screen already active, stopping it first');
        captureRef.current?.stop();
        setScreenOn(false);
      }

      setLoading(true);
      setError(null);
      updateStatus('requesting');

      try {
        modeRef.current = 'camera';
        console.log('[VideoPreview] Starting camera');

        await captureRef.current?.start({
          mode: 'camera',
          quality,
          frameCallback: (base64) => {
            setFrameCount((prev) => prev + 1);
            onFrameCapture(base64, 'camera');
          },
          errorCallback: (err) => {
            console.error('[VideoPreview] Camera error:', err.message);
            setError(err.message);
            setCameraOn(false);
            updateStatus('error');
            onError?.(err);
          },
        });

        setCameraOn(true);
        updateStatus('capturing');
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        console.error('[VideoPreview] Failed to start camera:', error.message);

        // Check if user denied permission
        if (error.name === 'NotAllowedError') {
          setError('Camera permission denied. Please check your browser settings.');
        } else if (error.name === 'NotFoundError') {
          setError('No camera found on this device.');
        } else {
          setError(error.message);
        }

        setCameraOn(false);
        updateStatus('error');
        onError?.(error);
      } finally {
        setLoading(false);
      }
    }
  }, [cameraOn, screenOn, quality, onFrameCapture, onError, updateStatus]);

  const handleScreenToggle = useCallback(async () => {
    if (screenOn) {
      // Stop screen share
      console.log('[VideoPreview] Stopping screen share');
      captureRef.current?.stop();
      setScreenOn(false);
      setFrameCount(0);
      modeRef.current = null;
      updateStatus('stopped');
    } else {
      // Start screen share
      if (cameraOn) {
        console.warn('[VideoPreview] Camera already active, stopping it first');
        captureRef.current?.stop();
        setCameraOn(false);
      }

      setLoading(true);
      setError(null);
      updateStatus('requesting');

      try {
        modeRef.current = 'screen';
        console.log('[VideoPreview] Starting screen share');

        await captureRef.current?.start({
          mode: 'screen',
          quality,
          frameCallback: (base64) => {
            setFrameCount((prev) => prev + 1);
            onFrameCapture(base64, 'screen');
          },
          errorCallback: (err) => {
            console.error('[VideoPreview] Screen share error:', err.message);
            setError(err.message);
            setScreenOn(false);
            updateStatus('error');
            onError?.(err);
          },
        });

        setScreenOn(true);
        updateStatus('capturing');
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        console.error('[VideoPreview] Failed to start screen share:', error.message);

        // Check if user cancelled
        if (error.name === 'NotAllowedError') {
          setError('Screen sharing cancelled.');
        } else {
          setError(error.message);
        }

        setScreenOn(false);
        updateStatus('error');
        onError?.(error);
      } finally {
        setLoading(false);
      }
    }
  }, [screenOn, cameraOn, quality, onFrameCapture, onError, updateStatus]);

  return (
    <div className="video-preview-panel rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      {/* Title */}
      <div className="mb-3 flex items-center gap-2">
        <span className="text-sm font-semibold text-[var(--text)]">📹 Video</span>
        {(cameraOn || screenOn) && frameCount > 0 && (
          <span className="rounded-full bg-green-500/20 px-2 py-1 text-xs text-green-500">
            {frameCount} frames
          </span>
        )}
      </div>

      {/* Video Preview */}
      {(cameraOn || screenOn) && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className="mb-3 w-full rounded-lg border border-[var(--border)] bg-black"
          style={{ aspectRatio: '16 / 9' }}
        />
      )}

      {/* Error Message */}
      {error && (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-2">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-500" />
          <p className="text-xs text-red-500">{error}</p>
        </div>
      )}

      {/* Controls */}
      <div className="flex gap-2">
        {/* Camera Button */}
        <button
          type="button"
          onClick={handleCameraToggle}
          disabled={loading || screenOn}
          aria-label="Toggle camera"
          className={`flex-1 flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
            cameraOn
              ? 'bg-green-500/20 text-green-500 hover:bg-green-500/30'
              : 'bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--border)] disabled:opacity-50'
          }`}
        >
          {loading && modeRef.current === 'camera' ? (
            <Loader2 className="size-4 animate-spin" />
          ) : cameraOn ? (
            <Camera className="size-4" />
          ) : (
            <CameraOff className="size-4" />
          )}
          {loading && modeRef.current === 'camera' ? 'Starting…' : cameraOn ? 'Camera On' : 'Camera'}
        </button>

        {/* Screen Share Button */}
        <button
          type="button"
          onClick={handleScreenToggle}
          disabled={loading || cameraOn}
          aria-label="Toggle screen share"
          className={`flex-1 flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
            screenOn
              ? 'bg-blue-500/20 text-blue-500 hover:bg-blue-500/30'
              : 'bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--border)] disabled:opacity-50'
          }`}
        >
          {loading && modeRef.current === 'screen' ? (
            <Loader2 className="size-4 animate-spin" />
          ) : screenOn ? (
            <Monitor className="size-4" />
          ) : (
            <MonitorOff className="size-4" />
          )}
          {loading && modeRef.current === 'screen' ? 'Starting…' : screenOn ? 'Sharing' : 'Screen'}
        </button>
      </div>

      {/* Info Text */}
      <p className="mt-2 text-[10px] text-[var(--muted)]">
        {cameraOn
          ? '📹 Camera active • Frames sent to agent'
          : screenOn
            ? '🖥️ Screen sharing • Frames sent to agent'
            : 'Enable camera or screen to share your view'}
      </p>
    </div>
  );
};
