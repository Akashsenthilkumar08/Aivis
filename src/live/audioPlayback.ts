/**
 * Gapless Web Audio API playback for streamed 24 kHz 16-bit PCM audio chunks.
 * Uses a small jitter buffer (~40 ms) and exposes instant clear() for barge-in.
 */

const OUTPUT_SAMPLE_RATE = 24000;
const JITTER_BUFFER_SEC = 0.04;

export interface AudioPlaybackCallbacks {
  onLevel?: (rms: number) => void;
  onSpeakingChange?: (speaking: boolean) => void;
}

export class LiveAudioPlayback {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private gainNode: GainNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private speaking = false;
  private rafId: number | null = null;
  private callbacks: AudioPlaybackCallbacks = {};

  init(callbacks: AudioPlaybackCallbacks = {}): void {
    this.callbacks = callbacks;

    if (!this.audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('UNSUPPORTED_BROWSER');
      }

      this.audioCtx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE, latencyHint: 'interactive' });
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = 1;

      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.audioCtx.destination);
    }

    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    this.startLevelLoop();
  }

  enqueuePcm16(pcm16Buffer: ArrayBuffer): void {
    if (!this.audioCtx || !this.gainNode) {
      this.init(this.callbacks);
    }
    const ctx = this.audioCtx!;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const int16 = new Int16Array(pcm16Buffer);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const audioBuffer = ctx.createBuffer(1, float32.length, OUTPUT_SAMPLE_RATE);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.gainNode!);

    const now = ctx.currentTime;
    if (this.nextStartTime < now) {
      this.nextStartTime = now + JITTER_BUFFER_SEC;
    }

    const startAt = this.nextStartTime;
    this.nextStartTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    if (!this.speaking) {
      this.speaking = true;
      this.callbacks.onSpeakingChange?.(true);
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && this.speaking) {
        this.speaking = false;
        this.callbacks.onSpeakingChange?.(false);
        this.callbacks.onLevel?.(0);
      }
    };

    source.start(startAt);
  }

  /**
   * Immediately stops all queued/playing audio chunks (used for barge-in).
   */
  clear(): void {
    for (const source of this.activeSources) {
      source.onended = null;
      try {
        source.stop();
        source.disconnect();
      } catch {
        // ignore if already stopped
      }
    }
    this.activeSources.clear();
    if (this.audioCtx) {
      this.nextStartTime = this.audioCtx.currentTime;
    } else {
      this.nextStartTime = 0;
    }
    if (this.speaking) {
      this.speaking = false;
      this.callbacks.onSpeakingChange?.(false);
    }
    this.callbacks.onLevel?.(0);
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  private startLevelLoop(): void {
    if (this.rafId !== null) return;
    const data = new Uint8Array(128);

    const tick = () => {
      if (!this.audioCtx) {
        this.rafId = null;
        return;
      }

      if (this.speaking && this.analyser) {
        this.analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = (data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.min(1, Math.sqrt(sumSq / data.length) * 2.2);
        this.callbacks.onLevel?.(rms);
      }

      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  destroy(): void {
    this.clear();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // ignore
      }
      this.gainNode = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        // ignore
      }
      this.analyser = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
