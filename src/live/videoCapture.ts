/**
 * Video Capture Module - Phase 1
 * Handles camera and screen sharing for real-time video input to Live agent.
 * Captures frames at 1 FPS and converts to base64 JPEG for transmission.
 */

export type VideoCaptureMode = 'camera' | 'screen';

export interface VideoCaptureOptions {
  mode: VideoCaptureMode;
  frameCallback: (base64: string) => void;
  errorCallback?: (error: Error) => void;
  quality?: number; // 0-1, default 0.65
}

export interface CaptureState {
  isCapturing: boolean;
  mode: VideoCaptureMode | null;
  frameCount: number;
  startTime: number;
}

export class VideoCapture {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private frameInterval: ReturnType<typeof setInterval> | null = null;
  private frameCallback: ((base64: string) => void) | null = null;
  private errorCallback: ((error: Error) => void) | null = null;
  private quality: number = 0.65;
  private state: CaptureState = {
    isCapturing: false,
    mode: null,
    frameCount: 0,
    startTime: 0,
  };

  /**
   * Start video capture from camera or screen
   */
  async start(options: VideoCaptureOptions): Promise<void> {
    if (this.state.isCapturing) {
      console.warn('[VideoCapture] Already capturing, stopping first');
      this.stop();
    }

    this.frameCallback = options.frameCallback;
    this.errorCallback = options.errorCallback ?? null;
    this.quality = options.quality ?? 0.65;

    try {
      console.log('[VideoCapture] Requesting', options.mode, 'access...');

      // Request media stream
      let mediaConstraints: MediaStreamConstraints;
      if (options.mode === 'camera') {
        mediaConstraints = {
          video: {
            facingMode: 'user',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        };
        this.stream = await navigator.mediaDevices.getUserMedia(mediaConstraints);
      } else {
        // Screen share
        this.stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            frameRate: { ideal: 2 }, // Let OS choose, we'll capture 1 FPS
          },
          audio: false,
        });
      }

      // Create video element to render stream
      if (!this.video) {
        this.video = document.createElement('video');
        this.video.style.display = 'none';
      }
      this.video.srcObject = this.stream;
      await this.video.play().catch((err) => {
        console.warn('[VideoCapture] Video play failed:', err);
      });

      // Create canvas for frame capture
      if (!this.canvas) {
        this.canvas = document.createElement('canvas');
      }

      // Set up frame capture loop (1 FPS = every 1000ms)
      this.state = {
        isCapturing: true,
        mode: options.mode,
        frameCount: 0,
        startTime: Date.now(),
      };

      console.log('[VideoCapture] Started capturing from', options.mode);

      // Capture first frame immediately
      await this.waitForVideoReady(500);
      this.captureFrame();

      // Then capture every 1 second
      this.frameInterval = setInterval(() => {
        this.captureFrame();
      }, 1000);

      // Handle stream end (user stops sharing)
      const onStreamEnd = () => {
        console.log('[VideoCapture] Stream ended by user');
        this.stop();
      };

      const tracks = this.stream.getTracks();
      for (const track of tracks) {
        track.onended = onStreamEnd;
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      console.error('[VideoCapture] Failed to start:', error.message);
      this.state.isCapturing = false;
      this.errorCallback?.(error);
      throw error;
    }
  }

  /**
   * Stop video capture and clean up resources
   */
  stop(): void {
    if (!this.state.isCapturing) {
      console.warn('[VideoCapture] Not capturing');
      return;
    }

    console.log('[VideoCapture] Stopping capture after', this.state.frameCount, 'frames');

    // Stop frame capture loop
    if (this.frameInterval) {
      clearInterval(this.frameInterval);
      this.frameInterval = null;
    }

    // Stop media tracks
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }

    // Clean up video element
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
    }

    // Clean up canvas
    if (this.canvas) {
      const ctx = this.canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    this.state = {
      isCapturing: false,
      mode: null,
      frameCount: 0,
      startTime: 0,
    };
  }

  /**
   * Check if currently capturing
   */
  isCapturing(): boolean {
    return this.state.isCapturing;
  }

  /**
   * Get current capture state
   */
  getState(): Readonly<CaptureState> {
    return { ...this.state };
  }

  /**
   * Wait for video to be ready for rendering
   */
  private async waitForVideoReady(timeoutMs: number): Promise<void> {
    if (!this.video) return;

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (
        this.video.readyState >= 2 && // HAVE_CURRENT_DATA
        this.video.videoWidth > 0 &&
        this.video.videoHeight > 0
      ) {
        console.log('[VideoCapture] Video ready:', this.video.videoWidth, 'x', this.video.videoHeight);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    console.warn('[VideoCapture] Video ready timeout');
  }

  /**
   * Capture single frame and call frameCallback
   */
  private captureFrame(): void {
    if (!this.state.isCapturing || !this.video || !this.canvas || !this.frameCallback) {
      return;
    }

    try {
      // Check video is ready
      if (this.video.readyState < 2 || this.video.videoWidth <= 0) {
        return;
      }

      // Set canvas size to match video (with max dimensions)
      const maxWidth = 640;
      const maxHeight = 480;
      const videoAspect = this.video.videoWidth / this.video.videoHeight;
      let canvasWidth = maxWidth;
      let canvasHeight = Math.round(maxWidth / videoAspect);
      if (canvasHeight > maxHeight) {
        canvasHeight = maxHeight;
        canvasWidth = Math.round(maxHeight * videoAspect);
      }

      this.canvas.width = canvasWidth;
      this.canvas.height = canvasHeight;

      // Draw video frame to canvas
      const ctx = this.canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(this.video, 0, 0, canvasWidth, canvasHeight);

      // Convert to JPEG base64
      const dataUrl = this.canvas.toDataURL('image/jpeg', this.quality);
      const base64 = dataUrl.split(',')[1]; // Remove data:image/jpeg;base64, prefix

      if (base64) {
        this.state.frameCount++;
        this.frameCallback(base64);

        if (this.state.frameCount % 10 === 0) {
          // Log every 10 frames (10 seconds)
          const elapsed = (Date.now() - this.state.startTime) / 1000;
          const fps = this.state.frameCount / elapsed;
          console.debug('[VideoCapture] Frames:', this.state.frameCount, '| FPS:', fps.toFixed(2));
        }
      }
    } catch (err) {
      console.error('[VideoCapture] Frame capture error:', err instanceof Error ? err.message : err);
    }
  }
}
